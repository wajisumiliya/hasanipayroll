package com.hasani.attendance.test;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.Camera;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import java.util.Collections;
import java.util.EnumMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** Foreground-only QR scanner. No photographs are stored, uploaded or retained. */
@SuppressWarnings("deprecation")
public final class QrScanActivity extends Activity implements SurfaceHolder.Callback {
 private Camera camera;private SurfaceHolder holder;private TextView status;private boolean foreground,surface;private long last;private int generation;private final AtomicBoolean decoding=new AtomicBoolean();private final ExecutorService worker=Executors.newSingleThreadExecutor();
 @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(0xff09182a);status=new TextView(this);status.setTextColor(0xffedcb87);status.setTextSize(20);status.setText("Point camera at a Hasani QR card • PIN still required");root.addView(status);SurfaceView preview=new SurfaceView(this);root.addView(preview,new LinearLayout.LayoutParams(-1,0,1));holder=preview.getHolder();holder.addCallback(this);setContentView(root);if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.CAMERA},91);}
 @Override public void onRequestPermissionsResult(int request,String[] p,int[] result){super.onRequestPermissionsResult(request,p,result);if(request==91){if(result.length==1&&result[0]==PackageManager.PERMISSION_GRANTED)start();else{setResult(RESULT_CANCELED);finish();}}}
 private void start(){if(!foreground||!surface||camera!=null||checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED)return;
  try{int selected=-1;Camera.CameraInfo info=new Camera.CameraInfo();for(int i=0;i<Camera.getNumberOfCameras();i++){Camera.getCameraInfo(i,info);if(selected<0)selected=i;if(info.facing==Camera.CameraInfo.CAMERA_FACING_BACK){selected=i;break;}}if(selected<0)throw new IllegalStateException();camera=Camera.open(selected);Camera.getCameraInfo(selected,info);
   int rotation=getWindowManager().getDefaultDisplay().getRotation();int degrees=rotation==1?90:rotation==2?180:rotation==3?270:0;camera.setDisplayOrientation(info.facing==Camera.CameraInfo.CAMERA_FACING_FRONT?(360-(info.orientation+degrees)%360)%360:(info.orientation-degrees+360)%360);
   Camera.Parameters params=camera.getParameters();if(params.getSupportedFocusModes()!=null&&params.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))params.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
   params.setPreviewFormat(android.graphics.ImageFormat.NV21);camera.setParameters(params);Camera.Size size=camera.getParameters().getPreviewSize();camera.setPreviewDisplay(holder);final int epoch=++generation;
   camera.setPreviewCallback((data,cam)->{long t=SystemClock.elapsedRealtime();if(!foreground||data==null||t-last<250||!decoding.compareAndSet(false,true))return;last=t;int bytes=size.width*size.height;if(bytes<=0||bytes>12000000||data.length<bytes){decoding.set(false);return;}byte[] copy=java.util.Arrays.copyOf(data,bytes);
    worker.execute(()->{try{PlanarYUVLuminanceSource src=new PlanarYUVLuminanceSource(copy,size.width,size.height,0,0,size.width,size.height,false);EnumMap<DecodeHintType,Object> hints=new EnumMap<>(DecodeHintType.class);hints.put(DecodeHintType.POSSIBLE_FORMATS,Collections.singletonList(BarcodeFormat.QR_CODE));String value=new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(src)),hints).getText();if(value!=null&&value.matches("HSA53:[A-Za-z0-9_-]{43}"))runOnUiThread(()->{if(foreground&&epoch==generation){setResult(RESULT_OK,new Intent().putExtra("qr",value));finish();}});}catch(Exception ignored){}finally{java.util.Arrays.fill(copy,(byte)0);decoding.set(false);}});
   });camera.startPreview();
  }catch(Exception e){stop();status.setText("Camera unavailable. Use a keyboard / USB QR reader or enter the QR card payload.");}}
 private void stop(){generation++;if(camera!=null){try{camera.setPreviewCallback(null);camera.stopPreview();}catch(Exception ignored){}camera.release();camera=null;}}
 @Override public void surfaceCreated(SurfaceHolder h){surface=true;start();}
 @Override public void surfaceChanged(SurfaceHolder h,int fmt,int w,int height){}
 @Override public void surfaceDestroyed(SurfaceHolder h){surface=false;stop();}
 @Override protected void onResume(){super.onResume();foreground=true;start();}
 @Override protected void onPause(){foreground=false;stop();super.onPause();}
 @Override protected void onDestroy(){stop();worker.shutdown();super.onDestroy();}
}
