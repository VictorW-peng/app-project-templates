package com.platform.core.web.filter;

import static org.assertj.core.api.Assertions.assertThat;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import com.platform.common.utils.RequestContext;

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
    void replacesUnsafeCallerRequestId()
    {
        String requestId = RequestIdFilter.resolveRequestId("bad\nrequest-id");

        assertThat(requestId).matches("[a-f0-9]{32}");
    }
}
