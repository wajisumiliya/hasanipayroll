package com.hasani.attendance.test;

import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Non-interactive V4.4 layout preview. Does not capture, enroll or identify fingers. */
final class DualThumbGuide {
    private DualThumbGuide(){}
    private static int dp(Context c,float size){return (int)(size*c.getResources().getDisplayMetrics().density+.5f);}
    private static TextView text(Context c,String value,int size,int color,boolean bold){
        TextView t=new TextView(c);t.setText(value);t.setTextSize(size);t.setTextColor(color);
        if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        t.setGravity(Gravity.CENTER);return t;
    }
    static LinearLayout create(Context c,boolean enrollment){
        LinearLayout outer=new LinearLayout(c);outer.setOrientation(LinearLayout.VERTICAL);
        TextView title=text(c,enrollment?"DUAL-THUMB ENROLLMENT":"DUAL-THUMB MODE • PREVIEW",12,0xfff5c868,true);
        outer.addView(title,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout row=new LinearLayout(c);row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams rowParams=new LinearLayout.LayoutParams(-1,-2);rowParams.topMargin=dp(c,5);outer.addView(row,rowParams);
        // Physical left/right alignment helps the staff learn the future mapping.
        addCard(c,row,"LEFT THUMB","BREAK",0xff9ed4fa,enrollment,true);
        addCard(c,row,"RIGHT THUMB","MAIN",0xfff5c868,enrollment,false);
        TextView notice=text(c,enrollment?"External SDK required • no thumb enrolled here":"External reader required • Android pilot remains active",11,0xffc3ceda,false);
        LinearLayout.LayoutParams note=new LinearLayout.LayoutParams(-1,-2);note.topMargin=dp(c,4);outer.addView(notice,note);
        return outer;
    }
    private static void addCard(Context c,LinearLayout parent,String finger,String role,int accent,boolean enrollment,boolean left){
        LinearLayout tile=new LinearLayout(c);tile.setOrientation(LinearLayout.VERTICAL);tile.setGravity(Gravity.CENTER);
        tile.setPadding(dp(c,7),dp(c,7),dp(c,7),dp(c,7));
        tile.setBackground(RoyalGoldArt.metalCard(c.getResources().getDisplayMetrics().density));
        LinearLayout.LayoutParams slot=new LinearLayout.LayoutParams(0,-2,1);if(left)slot.rightMargin=dp(c,7);parent.addView(tile,slot);
        LinearLayout heading=new LinearLayout(c);heading.setOrientation(LinearLayout.HORIZONTAL);heading.setGravity(Gravity.CENTER);
        int iconId=c.getResources().getIdentifier("fingerprint","drawable",c.getPackageName());
        if(iconId!=0){ImageView icon=new ImageView(c);Drawable d=c.getDrawable(iconId);if(d!=null){d=d.mutate();d.setTint(accent);icon.setImageDrawable(d);}icon.setImportantForAccessibility(ImageView.IMPORTANT_FOR_ACCESSIBILITY_NO);LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(dp(c,20),dp(c,20));ip.rightMargin=dp(c,5);heading.addView(icon,ip);}
        heading.addView(text(c,role,14,accent,true));
        tile.addView(heading,new LinearLayout.LayoutParams(-1,-2));
        tile.addView(text(c,finger,11,0xfff2f6fc,true));
        if(enrollment)tile.addView(text(c,"Pending SDK",11,0xffc3ceda,false));
    }
}
