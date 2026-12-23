package com.platform.common.integration.python;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.platform.common.error.IntegrationErrorCode;
import com.platform.common.exception.ServiceException;
import com.platform.common.integration.python.dto.PythonTaskExecuteRequest;
import com.platform.common.integration.python.vo.PythonTaskExecuteResponse;
import com.platform.common.utils.RequestContext;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

class PythonServiceClientTest
{
    @Test
    void springCreatesClientWithoutApplicationJackson2Mapper()
    {
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext())
        {
            context.registerBean(PythonServiceProperties.class, PythonServiceProperties::new);
            context.register(PythonServiceClient.class);
            context.refresh();

            assertFalse(context.getBeanFactory().containsSingleton("pythonServiceClient"));
            PythonServiceClient client = context.getBean(PythonServiceClient.class);
            ServiceException exception = assertThrows(ServiceException.class,
                    () -> client.executeTask(new PythonTaskExecuteRequest("echo", Map.of())));
            assertEquals(IntegrationErrorCode.PYTHON_SERVICE_DISABLED, exception.getErrorCode());
        }
    }

    @AfterEach
    void clearMdc()
    {
        RequestContext.clear();
    }

    @Test
    void executeTaskSendsTokenAndRequestId() throws Exception
    {
        AtomicReference<String> internalToken = new AtomicReference<>();
        AtomicReference<String> requestId = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/internal/tasks/execute", exchange -> {
            internalToken.set(exchange.getRequestHeaders().getFirst("X-Internal-Token"));
            requestId.set(exchange.getRequestHeaders().getFirst(RequestContext.REQUEST_ID_HEADER));
            byte[] response = """
                    {"success":true,"taskType":"echo","result":{"payload":{"message":"hello"}},"requestId":"java-request-id"}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (OutputStream os = exchange.getResponseBody())
            {
                os.write(response);
            }
        });
        server.start();
        try
        {
            MDC.put(RequestContext.REQUEST_ID_MDC_KEY, "java-request-id");
            PythonServiceClient client = newClient(server.getAddress().getPort(), true, "test-token");

            PythonTaskExecuteResponse response = client.executeTask(
                    new PythonTaskExecuteRequest("echo", Map.of("message", "hello")));

            assertTrue(response.isSuccess());
            assertEquals("echo", response.getTaskType());
            assertEquals("test-token", internalToken.get());
            assertEquals("java-request-id", requestId.get());
        }
        finally
        {
            server.stop(0);
        }
    }

    @Test
    void executeTaskRejectsWhenPythonServiceDisabled() throws IOException
    {
        PythonServiceClient client = newClient(18081, false, "test-token");

        ServiceException exception = assertThrows(ServiceException.class,
                () -> client.executeTask(new PythonTaskExecuteRequest("echo", Map.of())));

        assertEquals(IntegrationErrorCode.PYTHON_SERVICE_DISABLED, exception.getErrorCode());
    }

    @Test
    void executeTaskMapsUnauthorizedResponse() throws Exception
    {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/internal/tasks/execute", exchange -> {
            byte[] response = """
                    {"code":401,"errorCode":"PYTHON_WORKER_UNAUTHORIZED","msg":"内部服务 Token 无效","requestId":"java-request-id"}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(401, response.length);
            try (OutputStream os = exchange.getResponseBody())
            {
                os.write(response);
            }
        });
        server.start();
        try
        {
            PythonServiceClient client = newClient(server.getAddress().getPort(), true, "wrong-token");

            ServiceException exception = assertThrows(ServiceException.class,
                    () -> client.executeTask(new PythonTaskExecuteRequest("echo", Map.of())));

            assertEquals(IntegrationErrorCode.PYTHON_SERVICE_UNAUTHORIZED, exception.getErrorCode());
        }
        finally
        {
            server.stop(0);
        }
    }

    private PythonServiceClient newClient(int port, boolean enabled, String internalToken) throws IOException
    {
        PythonServiceProperties properties = new PythonServiceProperties();
        properties.setEnabled(enabled);
        properties.setBaseUrl("http://127.0.0.1:" + port);
        properties.setInternalToken(internalToken);
        properties.setConnectTimeoutMillis(1000);
        properties.setReadTimeoutMillis(3000);
        return new PythonServiceClient(properties, new ObjectMapper(), HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(properties.getConnectTimeoutMillis()))
                .build());
    }
}
