package com.hasani.attendance.test;

import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;

/**
 * EF01 optical reader protocol for a physically supervised hardware lab.
 * Only named commands; never upload/download templates or images, erase,
 * configure addresses/passwords, or authorize payroll. A checksum detects
 * transmission faults, NOT spoofing. Tested against a simulated reader.
 */
final class As608Protocol {
    interface Transport { byte[] exchange(byte[] request, int timeoutMs) throws IOException; }
    interface Progress { void update(String message); }
    static final int MAX_CAPACITY=1024;
    static final int READ_PARAMETERS=0x0f, COUNT=0x1d, INDEX=0x1f, IMAGE=0x01, CONVERT=0x02,
        SEARCH=0x04, MAKE_MODEL=0x05, STORE=0x06;
    static final int NO_FINGER=0x02, NOT_FOUND=0x09;
    private final Transport wire;
    private final BooleanSupplier allowed;
    As608Protocol(Transport wire,BooleanSupplier allowed){this.wire=wire;this.allowed=allowed;}
    static int word(byte[] a,int at){return ((a[at]&255)<<8)|(a[at+1]&255);}
    static byte[] command(int code,int... args){
        int size=args.length+3;
        byte[] b=new byte[9+size];
        b[0]=(byte)0xef;b[1]=1;Arrays.fill(b,2,6,(byte)0xff);b[6]=1;b[7]=(byte)(size>>8);b[8]=(byte)size;b[9]=(byte)code;
        for(int i=0;i<args.length;i++)b[10+i]=(byte)args[i];
        int sum=0;for(int i=6;i<b.length-2;i++)sum+=b[i]&255;
        b[b.length-2]=(byte)(sum>>8);b[b.length-1]=(byte)sum;return b;
    }
    static byte[] ack(byte[] b)throws IOException{
        if(b==null||b.length<12||b.length>75||b[0]!=(byte)0xef||b[1]!=1||b[6]!=7)
            throw new IOException("Invalid reader response header.");
        for(int i=2;i<6;i++)if(b[i]!=(byte)0xff)throw new IOException("Unexpected reader address.");
        int length=word(b,7);
        if(length<3||length>66||b.length!=9+length)throw new IOException("Invalid reader response length.");
        int sum=0;for(int i=6;i<b.length-2;i++)sum+=b[i]&255;
        if((sum&65535)!=word(b,b.length-2))throw new IOException("Reader response checksum mismatch.");
        return Arrays.copyOfRange(b,9,b.length-2);
    }
    private void check()throws IOException{if(!allowed.getAsBoolean()||Thread.currentThread().isInterrupted())throw new IOException("Reader operation cancelled.");}
    private byte[] query(int code,int... args)throws IOException{
        check();byte[] response=ack(wire.exchange(command(code,args),2200));check();return response;
    }
    private static void expect(byte[] p,int length,String stage)throws IOException{
        if(p.length!=length||p[0]!=0)
            throw new IOException(stage+" rejected (code "+String.format(java.util.Locale.ROOT,"%02X",p[0]&255)+").");
    }
    static final class Parameters{
        final int capacity,security,baud;
        Parameters(int c,int s,int b){capacity=c;security=s;baud=b;}
    }
    Parameters probe()throws IOException{
        byte[] p=query(READ_PARAMETERS);expect(p,17,"Read parameters");
        int cap=word(p,5),security=word(p,7),baud=word(p,15)*9600;
        if(cap<1||cap>MAX_CAPACITY||security<1||security>5||baud!=57600)
            throw new IOException("Unverified reader variant or serial configuration.");
        return new Parameters(cap,security,baud);
    }
    int templateCount(Parameters p)throws IOException{
        byte[] r=query(COUNT);expect(r,3,"Template count");
        int count=word(r,1);if(count>p.capacity)throw new IOException("Reader count exceeds capacity.");return count;
    }
    // Verify all reported index pages against the independent count. Never
    // infer a slot is empty from a failed read or unverified variant.
    boolean[] occupied(Parameters p)throws IOException{
        boolean[] used=new boolean[p.capacity];int total=0;
        int before=templateCount(p);
        for(int page=0;page<(p.capacity+255)/256;page++){
            byte[] r=query(INDEX,page);expect(r,33,"Read template index");
            for(int i=0;i<256;i++){
                boolean bit=(r[1+i/8]&(1<<(i%8)))!=0;
                int slot=page*256+i;
                if(slot>=p.capacity){if(bit)throw new IOException("Index exceeds reported capacity.");continue;}
                used[slot]=bit;if(bit)total++;
            }
        }
        if(total!=before||templateCount(p)!=before)throw new IOException("Reader index/count disagree or changed.");
        return used;
    }
    static final class WaitTimeout extends IOException{WaitTimeout(String message){super(message);}}
    private void waitImage(boolean requireFinger)throws IOException{
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(18);
        while(System.nanoTime()<end){
            byte[] r=query(IMAGE);
            if(r.length!=1)throw new IOException("Unexpected image response.");
            int code=r[0]&255;
            if(requireFinger&&code==0||!requireFinger&&code==NO_FINGER)return;
            if(code!=0&&code!=NO_FINGER)throw new IOException("Image capture failed; retry with clean sensor and finger.");
            try{Thread.sleep(100);}catch(InterruptedException e){Thread.currentThread().interrupt();throw new IOException("Reader operation cancelled.",e);}
        }
        throw new WaitTimeout(requireFinger?"No finger detected within test window.":"Remove the finger and retry.");
    }
    static final class Match{
        final int slot,score;
        Match(int s,int c){slot=s;score=c;}
    }
    private Match searchBuffer(Parameters p,int buffer)throws IOException{
        byte[] r=query(SEARCH,buffer,0,0,p.capacity>>8,p.capacity&255);
        if((r.length==1||r.length==5)&&(r[0]&255)==NOT_FOUND)return null;
        expect(r,5,"Fingerprint search");int slot=word(r,1),score=word(r,3);
        if(slot>=p.capacity||score==0)throw new IOException("Invalid fingerprint match result.");
        return new Match(slot,score);
    }
    Match identify(Parameters p,Progress progress)throws IOException{
        // Never accept a held finger from the previous operation as a new event.
        progress.update("Lift your finger, then place it on the reader.");
        waitImage(false);progress.update("Place your enrolled test thumb.");
        waitImage(true);expect(query(CONVERT,1),1,"Image conversion");
        return searchBuffer(p,1);
    }
    /**
     * Write only an explicitly selected empty test slot, checked twice against
     * the complete index and count. Both impressions must be nonduplicates.
     * A failed or uncertain STORE is never retried automatically.
     */
    void enrollEmptyTestSlot(Parameters p,int slot,Progress progress)throws IOException{
        if(slot<Math.max(0,p.capacity-4)||slot>=p.capacity)throw new IOException("Only the final four test slots are available.");
        boolean[] before=occupied(p);
        if(before[slot])throw new IOException("Test slot already occupied. No overwrite allowed.");
        progress.update("Lift finger, then place the requested test thumb.");
        waitImage(false);waitImage(true);
        expect(query(CONVERT,1),1,"First image conversion");
        if(searchBuffer(p,1)!=null)throw new IOException("This fingerprint is already stored. No enrollment made.");
        progress.update("Lift the thumb completely and place the SAME thumb again.");
        waitImage(false);waitImage(true);
        expect(query(CONVERT,2),1,"Second image conversion");
        if(searchBuffer(p,2)!=null)throw new IOException("This fingerprint is already stored. No enrollment made.");
        expect(query(MAKE_MODEL),1,"Two-impression match");
        if(!Arrays.equals(before,occupied(p)))throw new IOException("Reader inventory changed. No enrollment made.");
        progress.update("Storing test template in the reader only.");
        check();
        try{
            expect(query(STORE,1,slot>>8,slot&255),1,"Store test template");
            boolean[] after=occupied(p);before[slot]=true;
            if(!Arrays.equals(before,after))throw new IOException("Unexpected template inventory after store.");
        }catch(IOException e){throw new IOException("Test storage outcome uncertain. Inspect reader inventory before any retry. No payroll write.",e);}
    }
}

