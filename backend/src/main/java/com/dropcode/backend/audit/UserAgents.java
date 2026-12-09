package com.dropcode.backend.audit;

/** Turns a User-Agent header into something a person can read: "Safari · iOS · mobile". */
final class UserAgents {

    private UserAgents() {
    }

    static String describe(String ua) {
        if (ua == null || ua.isBlank()) {
            return null;
        }
        return browser(ua) + " · " + os(ua) + " · " + (mobile(ua) ? "mobile" : "desktop");
    }

    private static String browser(String ua) {
        if (ua.contains("Edg/")) return "Edge";
        if (ua.contains("OPR/") || ua.contains("Opera")) return "Opera";
        if (ua.contains("SamsungBrowser")) return "Samsung Internet";
        if (ua.contains("Firefox/") || ua.contains("FxiOS")) return "Firefox";
        if (ua.contains("CriOS") || ua.contains("Chrome/")) return "Chrome";
        if (ua.contains("Safari/")) return "Safari";
        if (ua.startsWith("curl/")) return "curl";
        return "Other";
    }

    private static String os(String ua) {
        if (ua.contains("iPhone") || ua.contains("iPad")) return "iOS";
        if (ua.contains("Android")) return "Android";
        if (ua.contains("Windows")) return "Windows";
        if (ua.contains("Mac OS X") || ua.contains("Macintosh")) return "macOS";
        if (ua.contains("CrOS")) return "ChromeOS";
        if (ua.contains("Linux")) return "Linux";
        return "Other";
    }

    private static boolean mobile(String ua) {
        return ua.contains("Mobile") || ua.contains("iPhone") || ua.contains("Android");
    }
}
