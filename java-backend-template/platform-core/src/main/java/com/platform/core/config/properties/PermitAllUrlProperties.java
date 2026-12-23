package com.platform.core.config.properties;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.apache.commons.lang3.RegExUtils;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.ApplicationContext;
import org.springframework.context.ApplicationContextAware;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.http.HttpMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import com.platform.common.annotation.Anonymous;

/**
 * 设置Anonymous注解允许匿名访问的url
 * 
 * @author platform
 */
@Configuration
public class PermitAllUrlProperties implements InitializingBean, ApplicationContextAware
{
    private static final Pattern PATTERN = Pattern.compile("\\{(.*?)\\}");

    private ApplicationContext applicationContext;

    private final Set<String> urls = new LinkedHashSet<>();

    private final Map<HttpMethod, Set<String>> methodUrls = new LinkedHashMap<>();

    public String ASTERISK = "*";

    @SuppressWarnings("deprecation")
    @Override
    public void afterPropertiesSet()
    {
        RequestMappingHandlerMapping mapping = applicationContext.getBean("requestMappingHandlerMapping", RequestMappingHandlerMapping.class);
        Map<RequestMappingInfo, HandlerMethod> map = mapping.getHandlerMethods();

        map.keySet().forEach(info -> {
            HandlerMethod handlerMethod = map.get(info);

            // 获取方法上边的注解 替代path variable 为 *
            Anonymous method = AnnotationUtils.findAnnotation(handlerMethod.getMethod(), Anonymous.class);
            Optional.ofNullable(method).ifPresent(anonymous -> addPermitAllUrls(info));

            // 获取类上边的注解, 替代path variable 为 *
            Anonymous controller = AnnotationUtils.findAnnotation(handlerMethod.getBeanType(), Anonymous.class);
            Optional.ofNullable(controller).ifPresent(anonymous -> addPermitAllUrls(info));
        });
    }

    void addPermitAllUrls(RequestMappingInfo info)
    {
        Set<String> patterns = Objects.requireNonNull(info.getPathPatternsCondition().getPatternValues());
        Set<org.springframework.web.bind.annotation.RequestMethod> methods = info.getMethodsCondition().getMethods();
        patterns.stream().map(url -> RegExUtils.replaceAll(url, PATTERN, ASTERISK)).forEach(url -> {
            if (methods.isEmpty())
            {
                urls.add(url);
                return;
            }
            methods.forEach(method -> methodUrls
                    .computeIfAbsent(HttpMethod.valueOf(method.name()), key -> new LinkedHashSet<>())
                    .add(url));
        });
    }

    @Override
    public void setApplicationContext(ApplicationContext context) throws BeansException
    {
        this.applicationContext = context;
    }

    public Set<String> getUrls()
    {
        return urls;
    }

    public Map<HttpMethod, Set<String>> getMethodUrls()
    {
        return methodUrls;
    }
}
