package com.hasani.attendance.test;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;

/** Original lightweight, resolution-independent cyan glass terminal artwork. No network assets. */
final class AquaTerminalArt extends Drawable {
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    @Override public void draw(Canvas c){
        Rect r=getBounds();int w=r.width(),h=r.height();
        if(w<=0||h<=0)return;
        c.save();c.translate(r.left,r.top);
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new LinearGradient(0,0,w,h,new int[]{0xffd3fcff,0xff77deee,0xff42bce2},new float[]{0,.55f,1},Shader.TileMode.CLAMP));
        c.drawRect(0,0,w,h,paint);paint.setShader(null);
        paint.setColor(0x18ffffff);paint.setStrokeWidth(1f);
        float step=Math.max(24,w/32f);
        for(float x=w*.52f;x<w;x+=step)c.drawLine(x,0,x,h,paint);
        for(float y=0;y<h;y+=step)c.drawLine(w*.52f,y,w,y,paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(Math.max(1,w/800f));
        for(int i=0;i<3;i++){
            float offset=i*h*.045f;
            Path wave=new Path();wave.moveTo(-w*.05f,h*.88f+offset);
            wave.cubicTo(w*.25f,h*.66f+offset,w*.66f,h*1.08f+offset,w*1.03f,h*.52f+offset);
            paint.setColor(0x65ffffff);c.drawPath(wave,paint);
        }
        c.restore();
    }
    @Override public void setAlpha(int alpha){/* decorative opaque background */}
    @Override public void setColorFilter(ColorFilter filter){/* no tint required */}
    @Override public int getOpacity(){return PixelFormat.OPAQUE;}
    private static GradientDrawable oval(int top,int bottom,int stroke,int size){
        GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{top,bottom});
        g.setShape(GradientDrawable.OVAL);g.setStroke(size,stroke);return g;
    }
    static Drawable sensor(float density){
        int d=Math.max(1,Math.round(density));
        LayerDrawable rings=new LayerDrawable(new Drawable[]{
            oval(0xffd6ffff,0xff59d7ef,0xfff8ffff,2*d),
            oval(0xff41caee,0xff218fc8,0xffb8faff,2*d),
            oval(0xff128dea,0xff06449f,0xffdbffff,2*d)});
        rings.setLayerInset(1,5*d,5*d,5*d,5*d);
        rings.setLayerInset(2,12*d,12*d,12*d,12*d);return rings;
    }
    static Drawable success(float density){
        return oval(0xfff1fff9,0xffbceada,0xff6ec9ad,Math.max(1,Math.round(2*density)));
    }
    static Drawable waiting(float density){
        return oval(0xffecfcff,0xffbcecf9,0xff6cc7ee,Math.max(1,Math.round(2*density)));
    }
}
