package com.platform.common.integration.python;

import java.io.IOException;
import java.net.ConnectException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.common.error.IntegrationErrorCode;
import com.platform.common.exception.ServiceException;
import com.platform.common.integration.python.dto.PythonErrorResponse;
import com.platform.common.integration.python.dto.PythonTaskExecuteRequest;
import com.platform.common.integration.python.vo.PythonTaskExecuteResponse;
import com.platform.common.utils.RequestContext;
import com.platform.common.utils.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

/**
 * Java 后端调用 Python 能力服务的统一客户端。
 */
@Component
@Lazy
public class PythonServiceClient
{
    private static final Logger log = LoggerFactory.getLogger(PythonServiceClient.class);

    private final PythonServiceProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Autowired(required = false)
    public PythonServiceClient(PythonServiceProperties properties)
    {
        this(properties, new ObjectMapper(), HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(properties.getConnectTimeoutMillis()))
                .build());
    }

    PythonServiceClient(PythonServiceProperties properties, ObjectMapper objectMapper, HttpClient httpClient)
    {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
    }

    public PythonTaskExecuteResponse executeTask(PythonTaskExecuteRequest request)
    {
        if (!properties.isEnabled())
        {
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_DISABLED);
        }

        HttpRequest httpRequest = buildPostRequest("/internal/tasks/execute", request);
        HttpResponse<String> response = send(httpRequest);
        if (response.statusCode() >= 200 && response.statusCode() < 300)
        {
            return readSuccessResponse(response.body());
        }

        throw mapErrorResponse(response);
    }

    private HttpRequest buildPostRequest(String path, Object body)
    {
        try
        {
            HttpRequest.Builder builder = HttpRequest.newBuilder(resolve(path))
                    .timeout(Duration.ofMillis(properties.getReadTimeoutMillis()))
                    .header(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                    .header("X-Internal-Token", properties.getInternalToken())
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)));

            String requestId = RequestContext.getRequestId();
            if (StringUtils.isNotEmpty(requestId))
            {
                builder.header(RequestContext.REQUEST_ID_HEADER, requestId);
            }
            return builder.build();
        }
        catch (JsonProcessingException e)
        {
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_BAD_RESPONSE, "Python 请求序列化失败")
                    .setDetailMessage(e.getMessage());
        }
    }

    private URI resolve(String path)
    {
        String baseUrl = properties.getBaseUrl();
        if (baseUrl.endsWith("/"))
        {
            baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        }
        return URI.create(baseUrl + path);
    }

    private HttpResponse<String> send(HttpRequest request)
    {
        try
        {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        }
        catch (HttpTimeoutException e)
        {
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_TIMEOUT)
                    .setDetailMessage(e.getMessage());
        }
        catch (ConnectException e)
        {
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_UNAVAILABLE)
                    .setDetailMessage(e.getMessage());
        }
        catch (IOException e)
        {
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_UNAVAILABLE)
                    .setDetailMessage(e.getMessage());
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_UNAVAILABLE)
                    .setDetailMessage(e.getMessage());
        }
    }

    private PythonTaskExecuteResponse readSuccessResponse(String body)
    {
        try
        {
            PythonTaskExecuteResponse response = objectMapper.readValue(body, PythonTaskExecuteResponse.class);
            if (response == null || !response.isSuccess())
            {
                throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_BAD_RESPONSE);
            }
            return response;
        }
        catch (JsonProcessingException e)
        {
            throw new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_BAD_RESPONSE)
                    .setDetailMessage(e.getMessage());
        }
    }

    private ServiceException mapErrorResponse(HttpResponse<String> response)
    {
        PythonErrorResponse errorResponse = readErrorResponse(response.body());
        String pythonErrorCode = errorResponse == null ? "" : errorResponse.getErrorCode();
        String pythonMessage = errorResponse == null ? "" : errorResponse.getMsg();

        log.warn("Python service returned non-success status={}, pythonErrorCode={}, requestId={}",
                response.statusCode(), pythonErrorCode, RequestContext.getRequestId());

        if (response.statusCode() == 401)
        {
            return new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_UNAUTHORIZED);
        }
        return new ServiceException(IntegrationErrorCode.PYTHON_SERVICE_ERROR)
                .setDetailMessage(pythonMessage);
    }

    private PythonErrorResponse readErrorResponse(String body)
    {
        if (StringUtils.isBlank(body))
        {
            return null;
        }
        try
        {
            return objectMapper.readValue(body, PythonErrorResponse.class);
        }
        catch (JsonProcessingException e)
        {
            return null;
        }
    }
}
