package com.platform.core.datasource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.util.Map;
import java.util.Properties;
import javax.sql.DataSource;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.mapping.SqlCommandType;
import org.apache.ibatis.builder.StaticSqlSource;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import com.github.pagehelper.dialect.helper.OracleDialect;
import com.github.pagehelper.dialect.helper.PostgreSqlDialect;
import com.github.pagehelper.page.PageAutoDialect;

class DynamicDataSourceTest
{
    @AfterEach
    void cleanup()
    {
        DynamicDataSourceContextHolder.clearDataSourceType();
    }

    @Test
    void routesDefaultAndExplicitSourcesWithoutFallback() throws Exception
    {
        DataSource master = source("jdbc:postgresql://localhost/platform");
        DataSource oracle = source("jdbc:oracle:thin:@//localhost:1521/service");
        DynamicDataSource routing = new DynamicDataSource(master, Map.of("MASTER", master, "ORACLE", oracle));
        assertThat(routing.getConnection()).isSameAs(master.getConnection());
        DynamicDataSourceContextHolder.setDataSourceType("ORACLE");
        assertThat(routing.getConnection()).isSameAs(oracle.getConnection());
        DynamicDataSourceContextHolder.setDataSourceType("SLAVE");
        assertThatThrownBy(routing::getConnection).isInstanceOf(IllegalStateException.class);
        DynamicDataSourceContextHolder.setDataSourceType("UNKNOWN");
        assertThatThrownBy(routing::getConnection).isInstanceOf(IllegalStateException.class);
        DynamicDataSourceContextHolder.setDataSourceType("MASTER");
        assertThat(routing.getConnection()).isSameAs(master.getConnection());
    }

    @Test
    void disabledOracleDoesNotConnectToMaster()
    {
        DataSource master = mock(DataSource.class);
        DynamicDataSource routing = new DynamicDataSource(master, Map.of("MASTER", master));
        DynamicDataSourceContextHolder.setDataSourceType("ORACLE");
        assertThatThrownBy(routing::getConnection).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void paginationDetectsEachDatabaseOnTheSameRoutingDataSource() throws Exception
    {
        DataSource master = source("jdbc:postgresql://localhost/platform");
        DataSource oracle = source("jdbc:oracle:thin:@//localhost:1521/service");
        DynamicDataSource routing = new DynamicDataSource(master, Map.of("MASTER", master, "ORACLE", oracle));
        Configuration configuration = new Configuration(new Environment("test", new JdbcTransactionFactory(), routing));
        MappedStatement statement = new MappedStatement.Builder(configuration, "test.select",
                new StaticSqlSource(configuration, "select id from example"), SqlCommandType.SELECT).build();
        Properties properties = new Properties();
        properties.setProperty("autoRuntimeDialect", "true");
        properties.setProperty("autoDialectClass", "old");
        properties.setProperty("closeConn", "true");
        PageAutoDialect dialect = new PageAutoDialect();
        dialect.setProperties(properties);
        for (String route : new String[] { "MASTER", "ORACLE", "MASTER" })
        {
            DynamicDataSourceContextHolder.setDataSourceType(route);
            try
            {
                dialect.initDelegateDialect(statement, null);
                assertThat(dialect.getDelegate()).isInstanceOf(
                        route.equals("ORACLE") ? OracleDialect.class : PostgreSqlDialect.class);
            }
            finally
            {
                dialect.clearDelegate();
            }
        }
    }

    private DataSource source(String url) throws Exception
    {
        DataSource source = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        DatabaseMetaData metadata = mock(DatabaseMetaData.class);
        when(source.getConnection()).thenReturn(connection);
        when(connection.getMetaData()).thenReturn(metadata);
        when(metadata.getURL()).thenReturn(url);
        return source;
    }
}
