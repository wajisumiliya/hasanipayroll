package com.hasani.attendance.test;
final class V93ActionBridge {
 static String wire(String action){
  switch(action){
   case "MAIN IN":case "MAIN OUT":return action;
   case "BREAK 1 START":return "MORNING IN";
   case "BREAK 1 END":return "MORNING OUT";
   case "BREAK 2 START":return "AFTERNOON IN";
   case "BREAK 2 END":return "AFTERNOON OUT";
   case "BREAK 3 START":return "EVENING IN";
   case "BREAK 3 END":return "EVENING OUT";
   default:throw new IllegalStateException("Synthetic action requires review; no signed attendance event");
  }
 }
}
