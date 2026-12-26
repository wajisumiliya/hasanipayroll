package com.hasani.attendance.test;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;

/** Native decorative surfaces; no employee data, biometric information or actions. */
final class RoyalGoldArt {
    private RoyalGoldArt() {}
    static Drawable metalCard(float density) { return new Surface(false,false,density); }
    static Drawable successCard(float density) { return new Surface(false,true,density); }
    static Drawable roundControl(boolean verified,float density) { return new Surface(true,verified,density); }

    private static final class Surface extends Drawable {
        private final boolean round,verified;
        private final float dp;
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        private int alpha=255;
        private ColorFilter filter;
        Surface(boolean round,boolean verified,float density) { this.round=round;this.verified=verified;dp=density; }

        private void fill(Canvas c,RectF r,float radius,Shader gradient) {
            paint.setStyle(Paint.Style.FILL);paint.setShader(gradient);paint.setColor(Color.WHITE);
            paint.setAlpha(alpha);paint.setColorFilter(filter);c.drawRoundRect(r,radius,radius,paint);paint.setShader(null);
        }
        private LinearGradient gold(RectF r) {
            return new LinearGradient(r.left,r.top,r.right,r.bottom,
                    new int[]{0xff735432,0xffefd28c,0xffffebbf,0xff9b794b,0xffe1ba72,0xff735432},
                    new float[]{0f,.18f,.34f,.52f,.79f,1f},Shader.TileMode.CLAMP);
        }
        @Override public void draw(Canvas c) {
            RectF r=new RectF(getBounds());if(r.width()<1||r.height()<1)return;
            float radius=round?Math.min(r.width(),r.height())/2:18*dp;
            fill(c,r,radius,gold(r));
            float rim=round?Math.max(3*dp,Math.min(10*dp,r.width()*.025f)):2.5f*dp;
            r.inset(rim,rim);
            if(r.width()<1||r.height()<1)return;
            radius=round?r.width()/2:Math.max(0,18*dp-rim);
            fill(c,r,radius,new LinearGradient(r.left,r.top,r.right,r.bottom,0xff03080e,0xff9c7447,Shader.TileMode.CLAMP));
            r.inset(Math.max(1,dp),Math.max(1,dp));
            if(r.width()<1||r.height()<1)return;
            radius=round?r.width()/2:Math.max(0,18*dp-rim-dp);
            if(round){
                fill(c,r,radius,new RadialGradient(r.left+r.width()*.37f,r.top+r.height()*.27f,
                        Math.max(r.width(),r.height())*.8f,verified?new int[]{0xff267b49,0xff0d462c,0xff09251c}:new int[]{0xff34404e,0xff19232f,0xff070c13},
                        new float[]{0,.53f,1},Shader.TileMode.CLAMP));
            }else{
                fill(c,r,radius,new LinearGradient(r.left,r.top,r.right,r.bottom,
                        verified?new int[]{0xff254739,0xff102d25,0xff1b3c31,0xff0a1b1a}:new int[]{0xff2d415a,0xff132439,0xff1b2b40,0xff0a1423},null,Shader.TileMode.CLAMP));
                int save=c.save();Path clip=new Path();clip.addRoundRect(r,radius,radius,Path.Direction.CW);c.clipPath(clip);
                paint.setStyle(Paint.Style.STROKE);paint.setColor(0x09ffffff);paint.setStrokeWidth(.6f*dp);
                for(float y=r.top-r.width();y<r.bottom;y+=4*dp)c.drawLine(r.left,y+r.width(),r.right,y,paint);
                paint.setStyle(Paint.Style.FILL);c.restoreToCount(save);
            }
        }
        @Override public void setAlpha(int value){alpha=value;invalidateSelf();}
        @Override public void setColorFilter(ColorFilter value){filter=value;invalidateSelf();}
        @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}
    }
}

