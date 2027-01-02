package com.hasani.attendance.test;
import java.io.*;
import java.time.*;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Bounded synthetic multi-employee rehearsal journal. Never produces a payroll proof. */
final class EnterpriseLabQueue {
    static final int LIMIT=128;
    private static final ZoneId MYT=ZoneId.of("Asia/Kuala_Lumpur");
    private static final byte[] AAD="HASANI-AS608-V7-SYNTHETIC-ONLY".getBytes(java.nio.charset.StandardCharsets.UTF_8);
    private final List<Event> events=new ArrayList<>();
    static final class Event{
        final int label;final long millis;final String action;
        Event(int label,long millis,String action){this.label=label;this.millis=millis;this.action=action;}
    }
    int size(){return events.size();}
    int count(int employee){int n=0;for(Event e:events)if(e.label/2==employee)n++;return n;}
    Event capture(int label,long millis){
        if(label<0||label>=4||millis<=0)throw new SecurityException("Unknown synthetic thumb");
        if(events.size()>=LIMIT)throw new IllegalStateException("Test journal full; retain or explicitly reset it.");
        int employee=label/2;ZonedDateTime at=Instant.ofEpochMilli(millis).atZone(MYT);
        boolean main=false,closed=false,open=false;int breaks=0;long prior=0;
        for(Event e:events)if(e.label/2==employee){
            if(e.millis>=millis)throw new IllegalStateException("Clock order inconsistent.");
            prior=e.millis;
            if(!Instant.ofEpochMilli(e.millis).atZone(MYT).toLocalDate().equals(at.toLocalDate()))continue;
            if("MAIN IN".equals(e.action))main=true;
            else if("MAIN OUT".equals(e.action))closed=true;
            else if(e.action.endsWith("START"))open=true;
            else if(e.action.endsWith("END")){open=false;breaks++;}
        }
        if(prior>0&&millis-prior<30000)throw new IllegalStateException("Same test employee: wait 30 seconds.");
        if(closed)throw new IllegalStateException("Test MAIN OUT already recorded.");
        String action;
        if(label%2==0){
            if(!main){if(at.getHour()<5)throw new IllegalStateException("MAIN IN opens at 05:00 MYT.");action="MAIN IN";}
            else{if(open)throw new IllegalStateException("Close the left-thumb break first.");if(at.getHour()<14)throw new IllegalStateException("MAIN OUT opens at 14:00 MYT.");action="MAIN OUT";}
        }else{
            if(!main)throw new IllegalStateException("Right-thumb MAIN IN required.");
            action=open?"BREAK "+(breaks+1)+" END":breaks<3?"BREAK "+(breaks+1)+" START":"PENDING REVIEW";
        }
        Event e=new Event(label,millis,action);events.add(e);return e;
    }
    long remainingBreakMillis(int employee,long now){
        if(employee<0||employee>1||now<=0)throw new IllegalArgumentException("Invalid synthetic receipt");
        LocalDate day=Instant.ofEpochMilli(now).atZone(MYT).toLocalDate();
        long start=0,used=0;
        for(Event e:events){
            if(e.label/2!=employee||e.millis>now||!Instant.ofEpochMilli(e.millis).atZone(MYT).toLocalDate().equals(day))continue;
            if(e.action.endsWith(" START"))start=e.millis;
            else if(e.action.endsWith(" END")&&start>0){used+=e.millis-start;start=0;}
        }
        return Math.max(0,5400000L-used);
    }
    byte[] encode()throws IOException{
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try(DataOutputStream out=new DataOutputStream(bytes)){out.writeInt(0x48374153);out.writeInt(events.size());for(Event e:events){out.writeByte(e.label);out.writeLong(e.millis);out.writeUTF(e.action);}}
        return bytes.toByteArray();
    }
    static EnterpriseLabQueue decode(byte[] bytes)throws IOException{
        if(bytes.length<8||bytes.length>8192)throw new IOException("Invalid test journal size");
        EnterpriseLabQueue q=new EnterpriseLabQueue();
        try(DataInputStream in=new DataInputStream(new ByteArrayInputStream(bytes))){
            if(in.readInt()!=0x48374153)throw new IOException("Unknown test journal version");
            int n=in.readInt();if(n<0||n>LIMIT)throw new IOException("Invalid test journal count");
            for(int i=0;i<n;i++){int label=in.readUnsignedByte();long at=in.readLong();String action=in.readUTF();if(!q.capture(label,at).action.equals(action))throw new IOException("Invalid test action history");}
            if(in.available()!=0)throw new IOException("Trailing test journal data");
        }return q;
    }
    static byte[] seal(SecretKey key,byte[] data)throws Exception{
        if(data.length<8||data.length>8192)throw new IOException("Invalid lab payload");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key);c.updateAAD(AAD);
        byte[] iv=c.getIV(),enc=c.doFinal(data);if(iv.length!=12)throw new SecurityException("Invalid IV");
        ByteArrayOutputStream out=new ByteArrayOutputStream();out.write(1);out.write(iv);out.write(enc);return out.toByteArray();
    }
    static byte[] open(SecretKey key,byte[] data)throws Exception{
        if(data.length<37||data.length>8221||data[0]!=1)throw new SecurityException("Invalid encrypted lab journal");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOfRange(data,1,13)));c.updateAAD(AAD);
        return c.doFinal(data,13,data.length-13);
    }
}
