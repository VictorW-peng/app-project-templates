package com.app.core.web.filter;

import static org.assertj.core.api.Assertions.assertThat;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import com.app.common.utils.RequestContext;

class RequestIdFilterTest
{
    private final RequestIdFilter filter = new RequestIdFilter();

    @Test
    void keepsSafeCallerRequestIdAndClearsMdcAfterRequest() throws Exception
    {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/system/user/list");
        request.addHeader(RequestContext.REQUEST_ID_HEADER, "gateway-20260901-01");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicReference<String> requestIdInsideChain = new AtomicReference<>();

        filter.doFilter(request, response, (req, res) -> requestIdInsideChain.set(RequestContext.getRequestId()));

        assertThat(requestIdInsideChain.get()).isEqualTo("gateway-20260901-01");
        assertThat(response.getHeader(RequestContext.REQUEST_ID_HEADER)).isEqualTo("gateway-20260901-01");
        assertThat(MDC.get(RequestContext.REQUEST_ID_MDC_KEY)).isNull();
    }

    @Test
    void replacesDuplicateRequestIds() throws Exception
    {
        var request = new MockHttpServletRequest("GET", "/api/auth/me");
        request.addHeader("X-Request-ID", "duplicate");
        request.addHeader("X-Request-ID", "duplicate");
        assertReplaced(request);
    }

    @ParameterizedTest
    @CsvSource({
        "X-Agent-Service-Token,secret",
        "Authorization,Bearer secret",
        "Cookie,first=ok; second=secret",
        "Cookie,first=ok; second=\"secret\""
    })
    void neverUsesCredentialsAsRequestIds(String header, String value) throws Exception
    {
        var request = new MockHttpServletRequest("GET", "/api/auth/me");
        request.addHeader("X-Request-ID", "secret");
        request.addHeader(header, value);
        assertReplaced(request);
    }

    private void assertReplaced(MockHttpServletRequest request) throws Exception
    {
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) ->
                assertThat(RequestContext.getRequestId()).matches("[a-f0-9]{32}").isEqualTo(response.getHeader("X-Request-ID")));
    }

    @Test
    void replacesUnsafeCallerRequestId() throws Exception
    {
        for (String id : List.of("bad\nrequest-id", "unsafe:id", "a".repeat(65)))
        {
            var request = new MockHttpServletRequest("GET", "/api/auth/me");
            request.addHeader("X-Request-ID", id);
            assertReplaced(request);
        }
    }
}
