# Mountains and waterfalls login

The sign-in screen uses seven bundled scenes, one per Malaysia weekday (UTC+8).
The current day changes automatically at Malaysia midnight while the page is
open. Debug builds offer weekday preview chips; release builds use the real day.

Monday uses an alpine lake and waterfall; Tuesday tropical cascades; Wednesday a
misty mountain valley; Thursday golden mountain light; Friday limestone peaks;
Saturday an alpine meadow waterfall; Sunday a lavender mountain dusk.
Each day has a matching button/accent palette and the same readable glass form.

Desktop keeps scenery on the left and the form on the right. Narrow web, Android,
and iOS use a centered scrolling form over the same daily scene. Date, live clock,
weather, password visibility, password recovery and existing sign-in actions are
preserved. No penguin or egg feature is connected.

The seven JPEGs under assets/login_mountains are bundled locally (about 5 MB in
total), so scenery does not depend on an external image host. Clock/weather periods
still follow Malaysia time, but each weekday keeps one stable landscape all day.
