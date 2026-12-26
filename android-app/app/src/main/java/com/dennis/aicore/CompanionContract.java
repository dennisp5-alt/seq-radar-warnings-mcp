package com.dennis.aicore;
/** Versioned Messenger wire protocol, shared with companion apps. No model files leave Core. */
public final class CompanionContract {
    private CompanionContract(){}
    public static final String PACKAGE="com.dennis.aicore", SERVICE=PACKAGE+".CompanionService";
    public static final int VERSION=1, PING=100, RUN=101, CANCEL=102, CALCULATE=103,
        READY=110, STATUS=111, RESULT=112, ERROR=113;
    public static final String MASTERING_GAIN="mastering_gain", WEATHER_DIAGNOSTICS="weather_diagnostics";
    public static final int MAX_MEASUREMENTS=4096;
    public static final int MAX_PROMPT=8000, MAX_IMAGE=256*1024, MAX_EDGE=512, MAX_WAITING=2;
    public static final String AUTH_PREF="companion_access", ENABLED="enabled", TOKEN="token";
    public static final String[] PROFILES={"general","vision","photo","camera","weather","audio","mastering"};
    public static boolean profile(String s){for(String p:PROFILES)if(p.equals(s))return true;return false;}
    public static boolean vision(String s){return "vision".equals(s)||"photo".equals(s)||"general".equals(s);}
    public static boolean structured(String s){return "photo".equals(s)||"camera".equals(s)||"engineering".equals(s);}
    public static boolean validModel(String s){return "auto".equals(s)||"e2b".equals(s)||"e4b".equals(s);}
    public static int output(int n){return n==128||n==256||n==512?n:256;}
}
