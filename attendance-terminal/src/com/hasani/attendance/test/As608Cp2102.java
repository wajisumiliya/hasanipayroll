package com.hasani.attendance.test;

import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.os.SystemClock;
import java.io.IOException;

/** Minimal CP2102 single-port USB UART for supervised laboratory testing.
 * Silicon Labs AN571. Communicates only with VID 10C4 PID EA60.
 * No third-party SDK, device configuration persistence, or payroll I/O. */
final class As608Cp2102 implements As608Protocol.Transport,AutoCloseable {
    private final UsbDeviceConnection connection;
    private final UsbInterface iface;
    private final UsbEndpoint in,out;
    private boolean closed;
    private byte[] tail=new byte[0];
    private As608Cp2102(UsbDeviceConnection c,UsbInterface i,UsbEndpoint r,UsbEndpoint w){connection=c;iface=i;in=r;out=w;}
    static boolean supported(UsbDevice device){return device!=null&&device.getVendorId()==0x10c4&&device.getProductId()==0xea60&&device.getInterfaceCount()==1;}
    static As608Cp2102 open(UsbManager manager,UsbDevice dev)throws IOException{
        if(!supported(dev)||!manager.hasPermission(dev))throw new IOException("Connect and authorize one supported CP2102 adapter.");
        UsbInterface i=dev.getInterface(0);UsbEndpoint r=null,w=null;
        for(int n=0;n<i.getEndpointCount();n++){
            UsbEndpoint e=i.getEndpoint(n);
            if(e.getType()!=UsbConstants.USB_ENDPOINT_XFER_BULK)continue;
            if(e.getDirection()==UsbConstants.USB_DIR_IN){if(r!=null)throw new IOException("Unexpected USB endpoints.");r=e;}
            else if(e.getDirection()==UsbConstants.USB_DIR_OUT){if(w!=null)throw new IOException("Unexpected USB endpoints.");w=e;}
        }
        if(r==null||w==null||r.getMaxPacketSize()<1||r.getMaxPacketSize()>1024)throw new IOException("CP2102 serial endpoints not found.");
        UsbDeviceConnection c=manager.openDevice(dev);if(c==null)throw new IOException("Unable to open USB serial adapter.");
        if(!c.claimInterface(i,true)){c.close();throw new IOException("Unable to claim serial interface.");}
        As608Cp2102 serial=new As608Cp2102(c,i,r,w);
        try{
            serial.control(0x00,1,null);                  // UART enabled
            serial.control(0x1e,0,new byte[]{0x00,(byte)0xe1,0x00,0x00}); // 57600, LE
            serial.control(0x03,0x0800,null);            // 8 data bits, no parity, 1 stop bit
            serial.control(0x13,0,new byte[16]);         // no hardware/software flow control
            serial.control(0x07,0x0300,null);            // DTR/RTS off
            serial.control(0x12,0x000f,null);            // clear UART TX/RX buffers
            return serial;
        }catch(IOException|RuntimeException e){serial.close();throw new IOException("CP2102 serial setup failed.",e);}
    }
    private void control(int request,int value,byte[] data)throws IOException{
        int length=data==null?0:data.length;
        if(connection.controlTransfer(0x41,request,value,iface.getId(),data,length,1200)!=length)
            throw new IOException("USB serial control rejected.");
    }
    private byte[] read(int length,long end)throws IOException{
        byte[] output=new byte[length];int offset=0;
        while(offset<length){
            if(Thread.currentThread().isInterrupted()||closed)throw new IOException("USB operation cancelled.");
            if(tail.length>0){
                int n=Math.min(tail.length,length-offset);System.arraycopy(tail,0,output,offset,n);
                tail=java.util.Arrays.copyOfRange(tail,n,tail.length);offset+=n;continue;
            }
            long remain=end-SystemClock.elapsedRealtime();if(remain<=0)throw new IOException("AS608 response timed out. Check wiring, power and baud.");
            byte[] packet=new byte[in.getMaxPacketSize()];
            int n=connection.bulkTransfer(in,packet,packet.length,(int)Math.min(remain,250));
            if(n>0)tail=java.util.Arrays.copyOf(packet,n);
        }
        return output;
    }
    @Override public byte[] exchange(byte[] request,int timeoutMs)throws IOException{
        if(closed||Thread.currentThread().isInterrupted())throw new IOException("USB operation cancelled.");
        if(tail.length!=0)throw new IOException("Unexpected serial bytes. Reconnect before continuing.");
        long end=SystemClock.elapsedRealtime()+timeoutMs;
        // Commands are small. Partial writes fail closed; never retransmit STORE.
        if(connection.bulkTransfer(out,request,request.length,timeoutMs)!=request.length)throw new IOException("USB command did not complete.");
        byte[] h=read(9,end);
        if(h[0]!=(byte)0xef||h[1]!=1||h[6]!=7)throw new IOException("Unexpected AS608 response header.");
        int size=As608Protocol.word(h,7);
        if(size<3||size>66)throw new IOException("Unexpected AS608 response length.");
        byte[] body=read(size,end),all=new byte[9+size];
        System.arraycopy(h,0,all,0,9);System.arraycopy(body,0,all,9,size);
        if(tail.length!=0)throw new IOException("Unexpected extra reader response.");
        return all;
    }
    @Override public void close(){
        if(closed)return;closed=true;
        try{control(0x00,0,null);}catch(Exception ignored){}
        try{connection.releaseInterface(iface);}finally{connection.close();}
    }
}
