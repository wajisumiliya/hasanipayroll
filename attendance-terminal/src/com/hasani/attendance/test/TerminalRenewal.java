package com.hasani.attendance.test;

import java.security.SecureRandom;
import java.util.Base64;

/** Branch terminal only. Persist the replacement before the server may invalidate the old token. */
final class TerminalRenewal {
    interface Store {
        State load() throws Exception;
        void save(State state) throws Exception;
    }
    interface Server {
        Status status(String token) throws Exception;
        void rotate(String current, String replacement, String expectedDevice) throws Exception;
    }
    interface Generator { String next(); }
    static final class Unauthorized extends Exception {}
    static final class State {
        final String current, pending, device;
        State(String current,String pending,String device){
            this.current=current;this.pending=pending;this.device=device;
            if(!current.isEmpty()&&!valid(current)||!pending.isEmpty()&&(!valid(pending)||pending.equals(current)||device.isEmpty()))throw new IllegalArgumentException("Invalid terminal storage");
        }
        static State empty(){return new State("","","");}
        static State current(String token){return new State(token,"","");}
    }
    static final class Status {
        final String device,branch,label,expires;
        final boolean enabled,due;
        final String[] methods;
        Status(String device,String branch,String label,String expires,boolean enabled,boolean due,String[] methods){
            if(device==null||device.isEmpty()||branch==null||branch.isEmpty())throw new IllegalArgumentException("Invalid terminal identity");
            this.device=device;this.branch=branch;this.label=label;this.expires=expires;this.enabled=enabled;this.due=due;this.methods=methods.clone();
        }
    }
    static final class Result {
        final String token;final Status status;final boolean retry;
        Result(String token,Status status,boolean retry){this.token=token;this.status=status;this.retry=retry;}
    }
    static boolean valid(String value){return value!=null&&value.matches("[A-Za-z0-9_-]{43}");}
    static String newToken(){byte[] bytes=new byte[32];new SecureRandom().nextBytes(bytes);try{return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);}finally{java.util.Arrays.fill(bytes,(byte)0);}}
    private final Store store;private final Server server;private final Generator generator;
    TerminalRenewal(Store store,Server server,Generator generator){this.store=store;this.server=server;this.generator=generator;}
    private Status check(String token,String expected)throws Exception{
        Status s=server.status(token);if(!expected.isEmpty()&&!expected.equals(s.device))throw new SecurityException("Terminal identity changed");return s;
    }
    /** Explicit administrator-supplied replacement, never discard existing storage until authority is confirmed. */
    Result authorize(String token)throws Exception{
        if(!valid(token))throw new IllegalArgumentException("Invalid terminal authorization");
        State previous;try{previous=store.load();}catch(Exception corrupted){previous=State.empty();}
        if(token.equals(previous.current)&&!previous.pending.isEmpty())return refresh();
        Status s=check(token,token.equals(previous.pending)?previous.device:"");store.save(State.current(token));return new Result(token,s,false);
    }
    Result refresh()throws Exception{
        State state=store.load();if(state.current.isEmpty())return null;
        // If the first rotation committed but its response was lost, the replacement is already local.
        if(!state.pending.isEmpty()){
            try{Status s=check(state.pending,state.device);store.save(State.current(state.pending));return new Result(state.pending,s,false);}
            catch(Unauthorized rejected){/* Only a definitive 401 permits probing the old token. */}
        }
        Status before=check(state.current,state.device);
        if(!before.enabled||!before.due)return new Result(state.current,before,!state.pending.isEmpty());
        if(state.pending.isEmpty()){
            String next=generator.next();if(!valid(next)||next.equals(state.current))throw new IllegalStateException("Invalid replacement");
            state=new State(state.current,next,before.device);
            // Failure to persist must never be followed by a renewal request.
            store.save(state);
        }
        try{server.rotate(state.current,state.pending,state.device);}
        catch(Exception uncertain){/* Never clear pending on a lost response, 409, 503 or other error. */}
        // Confirm the replacement with the same device ID, not merely an HTTP response.
        try{Status s=check(state.pending,state.device);store.save(State.current(state.pending));return new Result(state.pending,s,false);}
        catch(Unauthorized rejected){
            // Old token may still be valid (e.g. server disabled rotation during the request).
            // Keep the replacement encrypted for a later recovery attempt.
            return new Result(state.current,check(state.current,state.device),true);
        }
    }
}
