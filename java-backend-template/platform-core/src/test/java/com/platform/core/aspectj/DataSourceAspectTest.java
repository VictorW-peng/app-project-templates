package com.platform.core.aspectj;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import java.sql.Connection;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.EnableAspectJAutoProxy;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import com.platform.common.annotation.DataSource;
import com.platform.common.enums.DataSourceType;
import com.platform.core.datasource.DynamicDataSource;
import com.platform.core.datasource.DynamicDataSourceContextHolder;
import com.platform.system.service.RouteProbeService;

class DataSourceAspectTest
{
    @AfterEach
    void cleanup()
    {
        DynamicDataSourceContextHolder.clearDataSourceType();
        TransactionSynchronizationManager.clear();
    }

    @Test
    void methodOverridesClassAndNestedCallsRestoreOuterRoute()
    {
        RoutedService inner = proxy(new RoutedService());
        RoutedService outer = proxy(new RoutedService());
        outer.invoke(() -> {
            assertThat(route()).isEqualTo("ORACLE");
            assertThat(inner.master()).isEqualTo("MASTER");
            assertThat(route()).isEqualTo("ORACLE");
            assertThatThrownBy(() -> inner.invoke(() -> { throw new IllegalArgumentException("test"); }))
                    .isInstanceOf(IllegalArgumentException.class);
            assertThat(route()).isEqualTo("ORACLE");
        });
        assertThat(route()).isNull();
    }

    @Test
    void platformServiceUsesMasterAndRestoresOracleCaller()
    {
        AspectJProxyFactory factory = new AspectJProxyFactory(new RouteProbeService());
        factory.addAspect(new DataSourceAspect());
        RouteProbeService platform = factory.getProxy();
        proxy(new RoutedService()).invoke(() -> {
            assertThat(platform.readRoute()).isEqualTo("MASTER");
            assertThat(route()).isEqualTo("ORACLE");
            TransactionSynchronizationManager.setActualTransactionActive(true);
            try
            {
                assertThatThrownBy(platform::readRoute).isInstanceOf(IllegalStateException.class);
            }
            finally
            {
                TransactionSynchronizationManager.setActualTransactionActive(false);
            }
        });
        assertThat(route()).isNull();
    }

    @Test
    void outerFailureAlsoClearsContext()
    {
        assertThatThrownBy(() -> proxy(new RoutedService()).invoke(() -> {
            throw new IllegalStateException("test");
        })).isInstanceOf(IllegalStateException.class);
        assertThat(route()).isNull();
    }

    @Test
    void resolvesImplementationAnnotationsBehindJdkProxy()
    {
        AspectJProxyFactory factory = new AspectJProxyFactory(new Implementation());
        factory.setInterfaces(Reader.class);
        factory.setProxyTargetClass(false);
        factory.addAspect(new DataSourceAspect());
        Reader reader = factory.getProxy();
        assertThat(reader.read()).isEqualTo("ORACLE");
        assertThat(route()).isNull();
    }

    @Test
    void contextIsNotInheritedByAnotherThread()
    {
        proxy(new RoutedService()).invoke(() -> {
            assertThat(CompletableFuture.supplyAsync(DataSourceAspectTest::route).join()).isNull();
            assertThat(route()).isEqualTo("ORACLE");
        });
    }

    @Test
    void activeMasterTransactionRejectsOracleBeforeInvocation()
    {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        assertThatThrownBy(() -> proxy(new RoutedService()).invoke(() -> {
            throw new AssertionError("must not execute");
        })).isInstanceOf(IllegalStateException.class).hasMessageContaining("active transaction");
        assertThat(route()).isNull();
    }

    @Test
    void selectsOracleBeforeTransactionAndRejectsNestedCrossDatabase() throws Exception
    {
        javax.sql.DataSource master = mock(javax.sql.DataSource.class);
        javax.sql.DataSource oracle = mock(javax.sql.DataSource.class);
        Connection connection = mock(Connection.class);
        when(oracle.getConnection()).thenReturn(connection);
        when(connection.getAutoCommit()).thenReturn(true);
        DynamicDataSource routing = new DynamicDataSource(master, Map.of("MASTER", master, "ORACLE", oracle));
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext())
        {
            context.registerBean("dataSource", javax.sql.DataSource.class, () -> routing);
            context.register(TransactionTestConfiguration.class);
            context.refresh();
            RoutedService service = context.getBean(RoutedService.class);
            RoutedService inner = proxy(new RoutedService());
            service.invoke(() -> {
                assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isTrue();
                assertThat(route()).isEqualTo("ORACLE");
                assertThatThrownBy(inner::master).isInstanceOf(IllegalStateException.class);
                assertThat(route()).isEqualTo("ORACLE");
            });
            org.mockito.Mockito.verify(oracle).getConnection();
            org.mockito.Mockito.verify(connection).commit();
            assertThat(route()).isNull();
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();

            assertThatThrownBy(() -> service.invoke(() -> { throw new IllegalStateException("rollback"); }))
                    .isInstanceOf(IllegalStateException.class);
            org.mockito.Mockito.verify(connection).rollback();
            org.mockito.Mockito.verifyNoInteractions(master);
            assertThat(route()).isNull();
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
        }
    }

    private RoutedService proxy(RoutedService target)
    {
        AspectJProxyFactory factory = new AspectJProxyFactory(target);
        factory.setProxyTargetClass(true);
        factory.addAspect(new DataSourceAspect());
        return factory.getProxy();
    }

    private static String route()
    {
        return DynamicDataSourceContextHolder.getDataSourceType();
    }

    @DataSource(DataSourceType.ORACLE)
    public static class RoutedService
    {
        @Transactional
        public void invoke(Runnable work)
        {
            work.run();
        }

        @DataSource(DataSourceType.MASTER)
        public String master()
        {
            return route();
        }
    }

    public interface Reader
    {
        String read();
    }

    @Configuration(proxyBeanMethods = false)
    @EnableAspectJAutoProxy(proxyTargetClass = true)
    @EnableTransactionManagement
    static class TransactionTestConfiguration
    {
        @Bean
        DataSourceAspect dataSourceAspect()
        {
            return new DataSourceAspect();
        }

        @Bean
        RoutedService routedService()
        {
            return new RoutedService();
        }

        @Bean
        DataSourceTransactionManager transactionManager(javax.sql.DataSource dataSource)
        {
            return new DataSourceTransactionManager(dataSource);
        }
    }

    public static class Implementation implements Reader
    {
        @Override
        @DataSource(DataSourceType.ORACLE)
        public String read()
        {
            return route();
        }
    }
}
