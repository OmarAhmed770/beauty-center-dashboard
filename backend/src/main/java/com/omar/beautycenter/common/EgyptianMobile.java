package com.omar.beautycenter.common;

public final class EgyptianMobile {
    private EgyptianMobile() {}
    public static final String FORMAT = "01[0125][0-9]{8}";
    public static final String MESSAGE = "اكتب رقم موبايل مصري صحيح من 11 رقم يبدأ بـ 01 مثل 01012345678";
    public static String clean(String raw) {
        if (raw == null || raw.isEmpty()) return null;
        return raw.replaceAll("(?<=[0-9٠-٩])[ -]+(?=[0-9٠-٩])", "")
                .chars().collect(StringBuilder::new, (s,c) -> s.append((char)(c >= '٠' && c <= '٩' ? '0' + c - '٠' : c)), StringBuilder::append).toString();
    }
}
