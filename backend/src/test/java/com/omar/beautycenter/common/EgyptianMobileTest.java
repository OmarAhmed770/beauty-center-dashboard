package com.omar.beautycenter.common;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
class EgyptianMobileTest {
    @Test void validatesLocalNumbersAfterNormalization() {
        for(String p : new String[]{"010","011","012","015"}) assertThat(p+"12345678").matches(EgyptianMobile.FORMAT);
        for(String p : new String[]{"012","01312345678","01412345678","01612345678","010123456789","1012345678","+201012345678","201012345678","00101234567","02123456789"})
            assertThat(EgyptianMobile.clean(p)).doesNotMatch(EgyptianMobile.FORMAT);
        assertThat(EgyptianMobile.clean("٠١٠ ١٢٣٤-٥٦٧٨")).isEqualTo("01012345678");
        assertThat(EgyptianMobile.clean("")).isNull();
    }
}
