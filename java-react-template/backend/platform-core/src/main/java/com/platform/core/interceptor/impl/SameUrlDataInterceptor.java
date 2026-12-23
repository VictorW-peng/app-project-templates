package com.platform.core.interceptor.impl;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.concurrent.TimeUnit;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import com.alibaba.fastjson2.JSON;
import com.platform.common.annotation.RepeatSubmit;
import com.platform.common.constant.CacheConstants;
import com.platform.common.core.cache.CacheService;
import com.platform.common.filter.RepeatedlyRequestWrapper;
import com.platform.common.utils.StringUtils;
import com.platform.common.utils.http.HttpHelper;
import com.platform.core.interceptor.RepeatSubmitInterceptor;

/**
 * 按调用者、请求方法、URL 和参数摘要原子占位，窗口内相同请求只接受一次。
 * 
 * @author platform
 */
@Component
public class SameUrlDataInterceptor extends RepeatSubmitInterceptor
{
    // 令牌自定义标识
    @Value("${token.header}")
    private String header;

    @Autowired
    private CacheService cacheService;

    @Override
    public boolean isRepeatSubmit(HttpServletRequest request, RepeatSubmit annotation)
    {
        String nowParams = "";
        if (request instanceof RepeatedlyRequestWrapper)
        {
            RepeatedlyRequestWrapper repeatedlyRequest = (RepeatedlyRequestWrapper) request;
            nowParams = HttpHelper.getBodyString(repeatedlyRequest);
        }

        // body参数为空，获取Parameter的数据
        if (StringUtils.isEmpty(nowParams))
        {
            nowParams = JSON.toJSONString(request.getParameterMap());
        }
        // 只保存摘要，不将 Authorization 或完整请求参数写入共享缓存。
        String submitKey = StringUtils.trimToEmpty(request.getHeader(header));
        String fingerprint = JSON.toJSONString(new String[] {
                submitKey, request.getMethod(), request.getRequestURI(), nowParams });
        try
        {
            String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(fingerprint.getBytes(StandardCharsets.UTF_8)));
            return !cacheService.setIfAbsent(CacheConstants.REPEAT_SUBMIT_KEY + digest,
                    Boolean.TRUE, annotation.interval(), TimeUnit.MILLISECONDS);
        }
        catch (NoSuchAlgorithmException exception)
        {
            throw new IllegalStateException("SHA-256 is required for repeat-submit protection", exception);
        }
    }
}
