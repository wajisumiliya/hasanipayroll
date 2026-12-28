package com.hasani.attendance.test;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;

/** Native, resolution-independent artwork for the Executive Diamond edition. */
final class SapphireTerminalArt extends Drawable {
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    @Override public void draw(Canvas canvas){
        Rect r=getBounds();int w=r.width(),h=r.height();
        if(w<=0||h<=0)return;
        canvas.save();canvas.translate(r.left,r.top);
        paint.setStyle(Paint.Style.FILL);
        paint.setShader(new LinearGradient(0,0,w,h,new int[]{0xff080e14,0xff1d2730,0xff090e14},new float[]{0,.62f,1},Shader.TileMode.CLAMP));
        canvas.drawRect(0,0,w,h,paint);paint.setShader(null);
        // A restrained platinum glow provides depth without competing with text.
        paint.setShader(new RadialGradient(w*.77f,h*.34f,Math.max(w,h)*.58f,new int[]{0x406f94af,0x183f5666,0x00090e14},null,Shader.TileMode.CLAMP));
        canvas.drawRect(0,0,w,h,paint);paint.setShader(null);
        // Angular champagne facets at the right edge, behind functional content.
        Path ribbon=new Path();ribbon.moveTo(w*.65f,h*.37f);
        ribbon.lineTo(w*.90f,h*.16f);ribbon.lineTo(w,h*.04f);
        ribbon.lineTo(w,h*.30f);ribbon.lineTo(w*.86f,h*.47f);ribbon.close();
        paint.setShader(new LinearGradient(w*.65f,h*.38f,w,h*.08f,new int[]{0x001e2830,0x555b6973,0x88b59660},null,Shader.TileMode.CLAMP));
        canvas.drawPath(ribbon,paint);paint.setShader(null);
        Path rim=new Path();rim.moveTo(w*.65f,h*.37f);rim.lineTo(w*.90f,h*.16f);rim.lineTo(w,h*.04f);
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(Math.max(1,w/1100f));paint.setColor(0x99e6c88b);canvas.drawPath(rim,paint);
        paint.setStyle(Paint.Style.FILL);canvas.restore();
    }
    @Override public void setAlpha(int alpha){/* decorative opaque surface */}
    @Override public void setColorFilter(ColorFilter filter){/* fixed approved palette */}
    @Override public int getOpacity(){return PixelFormat.OPAQUE;}
    private static GradientDrawable oval(int top,int bottom,int stroke,int size){
        GradientDrawable g=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{top,bottom});
        g.setShape(GradientDrawable.OVAL);g.setStroke(size,stroke);return g;
    }
    static Drawable sensor(float density){
        int d=Math.max(1,Math.round(density));
        LayerDrawable rings=new LayerDrawable(new Drawable[]{
            oval(0xff39444d,0xff141b22,0xff8b714b,2*d),
            oval(0xffe1c48d,0xff957345,0xfff8e5b6,2*d),
            oval(0xff465968,0xff222f3a,0xffa5beca,2*d),
            oval(0xff263744,0xff0f1720,0xffd3b67b,1*d)});
        rings.setLayerInset(1,4*d,4*d,4*d,4*d);
        rings.setLayerInset(2,9*d,9*d,9*d,9*d);
        rings.setLayerInset(3,15*d,15*d,15*d,15*d);return rings;
    }
    static Drawable success(float density){
        return oval(0xff0b3d37,0xff062a2c,0xff39e992,Math.max(1,Math.round(3*density)));
    }
    static Drawable waiting(float density){
        return oval(0xff103b57,0xff071b39,0xff36e8f4,Math.max(1,Math.round(2*density)));
    }
    /** Small line icons matching the approved MAIN/calendar and BREAK/cup cards. */
    static Drawable intentIcon(boolean main,int color){
        return new Drawable(){
            private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
            @Override public void draw(Canvas c){
                Rect b=getBounds();c.save();c.translate(b.left,b.top);c.scale(b.width()/24f,b.height()/24f);
                p.setColor(color);p.setStrokeWidth(1.7f);p.setStyle(Paint.Style.STROKE);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
                if(main){
                    c.drawRoundRect(new RectF(3,5,21,21),2,2,p);c.drawLine(3,10,21,10,p);c.drawLine(8,3,8,7,p);c.drawLine(16,3,16,7,p);
                }else{
                    Path cup=new Path();cup.moveTo(4,9);cup.lineTo(17,9);cup.lineTo(17,14);cup.quadTo(17,19,10.5f,19);cup.quadTo(4,19,4,14);cup.close();c.drawPath(cup,p);
                    c.drawArc(new RectF(14,10,22,16),-90,180,false,p);c.drawLine(3,22,20,22,p);
                    c.drawLine(8,3,8,6,p);c.drawLine(13,2,13,6,p);
                }
                c.restore();
            }
            @Override public void setAlpha(int alpha){p.setAlpha(alpha);}
            @Override public void setColorFilter(ColorFilter f){p.setColorFilter(f);}
            @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}
        };
    }
}

