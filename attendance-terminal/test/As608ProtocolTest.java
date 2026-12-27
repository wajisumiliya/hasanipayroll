package com.hasani.attendance.test;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Arrays;

public final class As608ProtocolTest {
    private static int checks=0;
    interface Action {void run()throws Exception;}
    static void ok(boolean b,String message){checks++;if(!b)throw new AssertionError(message);}
    static void fail(Action a,String message)throws Exception{
        try{a.run();throw new AssertionError("Expected failure: "+message);}catch(IOException x){ok(x.getMessage()!=null,message);}
    }
    static byte[] packet(int... p){
        byte[] a=new byte[11+p.length];a[0]=(byte)0xef;a[1]=1;Arrays.fill(a,2,6,(byte)0xff);a[6]=7;a[8]=(byte)(p.length+2);
        for(int i=0;i<p.length;i++)a[9+i]=(byte)p[i];
        int sum=0;for(int i=6;i<a.length-2;i++)sum+=a[i]&255;a[a.length-2]=(byte)(sum>>8);a[a.length-1]=(byte)sum;return a;
    }
    static final class Reader implements As608Protocol.Transport{
        final ArrayDeque<byte[]> requests=new ArrayDeque<>(),responses=new ArrayDeque<>();
        int stores=0;
        Reader add(int cmd,byte[] ack,int... args){requests.add(As608Protocol.command(cmd,args));responses.add(ack);return this;}
        public byte[] exchange(byte[] cmd,int timeout)throws IOException{
            ok(timeout>0&&timeout<=2500,"Bounded timeout");
            ok(!requests.isEmpty(),"No unplanned command");
            ok(Arrays.equals(requests.remove(),cmd),"Exact command");
            if((cmd[9]&255)==As608Protocol.STORE)stores++;
            return responses.remove();
        }
        void done(){ok(requests.isEmpty()&&responses.isEmpty(),"All expected commands");}
    }
    static byte[] params(int c){return packet(0,0,0,0,0,c>>8,c&255,0,3,255,255,255,255,0,2,0,6);}
    static Reader inventory(Reader r,int... slots){
        int[] p=new int[33];for(int x:slots)p[1+x/8]|=1<<(x%8);
        return r.add(As608Protocol.COUNT,packet(0,0,slots.length)).add(As608Protocol.INDEX,packet(p),0).add(As608Protocol.COUNT,packet(0,0,slots.length));
    }
    static Reader impression(Reader r,int buffer,boolean duplicate){
        return r.add(As608Protocol.IMAGE,packet(2)).add(As608Protocol.IMAGE,packet(0)).add(As608Protocol.CONVERT,packet(0),buffer)
            .add(As608Protocol.SEARCH,duplicate?packet(0,0,2,0,89):packet(9),buffer,0,0,0,162);
    }
    static As608Protocol protocol(Reader r){return new As608Protocol(r,()->true);}
    public static void main(String[] args)throws Exception{
        ok(Arrays.equals(As608Protocol.command(15),new byte[]{(byte)0xef,1,-1,-1,-1,-1,1,0,3,15,0,19}),"Known read frame");
        byte[] good=packet(0,0,15);ok(Arrays.equals(As608Protocol.ack(good),new byte[]{0,0,15}),"Valid ACK");
        byte[] bad=good.clone();bad[bad.length-1]^=1;fail(()->As608Protocol.ack(bad),"Checksum");
        byte[] wrong=good.clone();wrong[2]=0;fail(()->As608Protocol.ack(wrong),"Address");
        fail(()->As608Protocol.ack(Arrays.copyOf(good,good.length-1)),"Truncated ACK");
        byte[] kind=good.clone();kind[6]=1;fail(()->As608Protocol.ack(kind),"Wrong packet kind");
        Reader first=new Reader().add(As608Protocol.READ_PARAMETERS,params(162));As608Protocol.Parameters p=protocol(first).probe();
        ok(p.capacity==162&&p.security==3&&p.baud==57600,"Capacity from reader");first.done();
        Reader invalid=new Reader().add(As608Protocol.READ_PARAMETERS,params(2048));fail(()->protocol(invalid).probe(),"Unsupported capacity");invalid.done();
        int slot=As608LabIdentity.slotFor(162,0);ok(slot==158,"Reserved tail slot");
        Reader enrollment=inventory(new Reader());impression(enrollment,1,false);impression(enrollment,2,false);
        enrollment.add(As608Protocol.MAKE_MODEL,packet(0));inventory(enrollment);
        enrollment.add(As608Protocol.STORE,packet(0),1,0,slot);inventory(enrollment,slot);
        protocol(enrollment).enrollEmptyTestSlot(p,slot,msg->{});ok(enrollment.stores==1,"One store");enrollment.done();
        Reader occupied=inventory(new Reader(),slot);fail(()->protocol(occupied).enrollEmptyTestSlot(p,slot,msg->{}),"Occupied slot");ok(occupied.stores==0,"No overwrite");occupied.done();
        Reader duplicate=inventory(new Reader());impression(duplicate,1,true);fail(()->protocol(duplicate).enrollEmptyTestSlot(p,slot,msg->{}),"Duplicate");ok(duplicate.stores==0,"No duplicate store");duplicate.done();
        Reader mismatch=inventory(new Reader());impression(mismatch,1,false);impression(mismatch,2,false);mismatch.add(As608Protocol.MAKE_MODEL,packet(10));
        fail(()->protocol(mismatch).enrollEmptyTestSlot(p,slot,msg->{}),"Mismatch");ok(mismatch.stores==0,"No mismatched store");mismatch.done();
        Reader changed=inventory(new Reader());impression(changed,1,false);impression(changed,2,false);changed.add(As608Protocol.MAKE_MODEL,packet(0));inventory(changed,1);
        fail(()->protocol(changed).enrollEmptyTestSlot(p,slot,msg->{}),"Changed inventory");ok(changed.stores==0,"No store");changed.done();
        Reader uncertain=inventory(new Reader());impression(uncertain,1,false);impression(uncertain,2,false);uncertain.add(As608Protocol.MAKE_MODEL,packet(0));inventory(uncertain);uncertain.add(As608Protocol.STORE,packet(1),1,0,slot);
        fail(()->protocol(uncertain).enrollEmptyTestSlot(p,slot,msg->{}),"Uncertain STORE");ok(uncertain.stores==1,"Never retry");uncertain.done();
        Reader cancelled=new Reader();fail(()->new As608Protocol(cancelled,()->false).probe(),"Cancel before transport");cancelled.done();
        Reader outside=new Reader();fail(()->protocol(outside).enrollEmptyTestSlot(p,1,msg->{}),"Non-test slot");outside.done();
        Reader match=new Reader().add(As608Protocol.IMAGE,packet(2)).add(As608Protocol.IMAGE,packet(0)).add(As608Protocol.CONVERT,packet(0),1).add(As608Protocol.SEARCH,packet(0,0,slot,0,78),1,0,0,0,162);
        As608Protocol.Match m=protocol(match).identify(p,msg->{});ok(m.slot==slot&&m.score==78,"1:N");match.done();
        Reader unknown=new Reader();impression(unknown,1,false);ok(protocol(unknown).identify(p,msg->{})==null,"No match");unknown.done();
        Reader outOfRange=new Reader().add(As608Protocol.IMAGE,packet(2)).add(As608Protocol.IMAGE,packet(0)).add(As608Protocol.CONVERT,packet(0),1).add(As608Protocol.SEARCH,packet(0,0,162,0,78),1,0,0,0,162);
        fail(()->protocol(outOfRange).identify(p,msg->{}),"Invalid slot");outOfRange.done();
        As608LabIdentity labels=new As608LabIdentity();
        ok(labels.labelFor(slot)==-1,"Unknown slot cannot identify");
        labels.verifiedEnrollment(162,0);labels.verifiedEnrollment(162,1);labels.verifiedEnrollment(162,2);
        ok(labels.labelFor(slot)==0&&labels.labelFor(slot+1)==1&&labels.labelFor(slot+2)==2,"Dual thumb mapping");
        ok(labels.allowTestCapture(0,1000),"First employee");
        ok(!labels.allowTestCapture(1,1500),"Same employee cooldown across thumbs");
        ok(labels.allowTestCapture(2,1500),"Second employee immediate");
        ok(!labels.allowTestCapture(2,3000),"Independent cooldown");
        ok(labels.allowTestCapture(1,31000),"30 seconds elapsed");
        ok(!labels.allowTestCapture(-1,32000),"Unknown identity");labels.clear();ok(labels.labelFor(slot)==-1,"Session cleared");
        System.out.println("AS608 protocol and isolated identity lab: "+checks+" assertions passed");
    }
}
