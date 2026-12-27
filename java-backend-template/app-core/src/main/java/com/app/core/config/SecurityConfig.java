package com.app.core.config;

import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import com.app.core.web.service.AgentBridge;
import com.app.core.web.service.TokenService;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import com.app.core.config.properties.PermitAllUrlProperties;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.JwtAuthenticationTokenFilter;
import com.app.core.security.handle.AuthenticationEntryPointImpl;

/**
 * spring security配置
 * 
 * @author app
 */
@EnableMethodSecurity(prePostEnabled = true, securedEnabled = true)
@Configuration
@EnableConfigurationProperties({SessionProperties.class, com.app.common.config.XinjingSettings.class})
public class SecurityConfig
{
    @Bean
    public AgentBridge agentBridge(@Value("${app.agent-bridge.enabled:false}") boolean enabled,
            @Value("${app.agent-bridge.app-id:}") String appId, @Value("${app.agent-bridge.token:}") String token,
            @Value("${token.secret}") String jwt, TokenService tokens, SessionProperties sessions)
    {
        return new AgentBridge(enabled, appId, token, jwt, tokens, sessions);
    }

    @Bean
    public Clock sessionClock() { return Clock.systemUTC(); }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception
    {
        return configuration.getAuthenticationManager();
    }

    @Bean
    protected SecurityFilterChain filterChain(HttpSecurity httpSecurity, JwtAuthenticationTokenFilter authenticationTokenFilter,
            AuthenticationEntryPointImpl unauthorizedHandler, PermitAllUrlProperties permitAllUrl,
            com.app.common.config.XinjingSettings xj) throws Exception
    {
        return httpSecurity
            // Cookie 写请求在凭据过滤器中先校验 Origin 与固定头。
            .csrf(csrf -> csrf.disable())
            // 敏感响应由凭据过滤器显式设置 no-store。
            .headers((headersCustomizer) -> {
                headersCustomizer.cacheControl(cache -> cache.disable()).frameOptions(options -> options.sameOrigin());
            })
            // 认证失败处理类
            .exceptionHandling(exception -> exception.authenticationEntryPoint(unauthorizedHandler))
            // 基于token，所以不需要session
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            // 注解标记允许匿名访问的url
            .authorizeHttpRequests((requests) -> {
                if (xj.connected()) requests.requestMatchers(HttpMethod.GET, "/xinjing/entry").permitAll();
                requests.requestMatchers(HttpMethod.POST, AgentBridge.RESOLVE, AgentBridge.DECIDE, AgentBridge.LIST)
                        .hasAuthority(AgentBridge.AUTHORITY).requestMatchers("/internal/**").denyAll();
                permitAllUrl.getMethodUrls().forEach((method, urls) ->
                    requests.requestMatchers(method, urls.toArray(String[]::new)).permitAll());
                permitAllUrl.getUrls().forEach(url -> requests.requestMatchers(url).permitAll());
                // 退出由 Controller 校验凭据存在性，以支持已过期登录的幂等退出。
                requests.requestMatchers(HttpMethod.POST, "/auth/login", "/auth/logout").permitAll()
                    // 负载均衡器与 Prometheus 只需要只读状态和抓取数据。
                    .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/liveness",
                        "/actuator/health/readiness", "/actuator/prometheus").permitAll()
                    // 单项指标和应用信息用于诊断，仅超级管理员或专用监控权限可读取。
                    .requestMatchers(HttpMethod.GET, "/actuator/metrics/**", "/actuator/info")
                        .hasAnyAuthority("*:*:*", "monitor:metrics:query")
                    // 静态资源，可匿名访问
                    .requestMatchers(HttpMethod.GET, "/", "/*.html", "/**.html", "/**.css", "/**.js", "/profile/**").permitAll()
                    .requestMatchers(HttpMethod.GET, "/swagger-ui.html", "/v3/api-docs/**", "/swagger-ui/**").permitAll()
                    // 除上面外的所有请求全部需要鉴权认证
                    .anyRequest().authenticated();
            })
            .logout(logout -> logout.disable())
            .addFilterBefore(authenticationTokenFilter, UsernamePasswordAuthenticationFilter.class)
            .build();
    }

    /**
     * 强散列哈希加密实现
     */
    @Bean
    public BCryptPasswordEncoder bCryptPasswordEncoder()
    {
        return new BCryptPasswordEncoder();
    }
}
