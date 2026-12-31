package com.app.web.config;

import java.sql.Connection;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class CacheHealthConfigurationTest
{
    @Test
    void readinessOnlyChecksAndReturnsPooledConnections() throws Exception
    {
        var pool = mock(DataSource.class);
        var connection = mock(Connection.class);
        when(pool.getConnection()).thenReturn(connection, connection).thenThrow(new SQLException("private"));
        when(connection.isValid(2)).thenReturn(true, false);
        var indicator = new CacheHealthConfiguration().enrollmentHealthIndicator(pool);

        assertThat(indicator.health().getStatus().getCode()).isEqualTo("UP");
        assertThat(indicator.health().getStatus().getCode()).isEqualTo("DOWN");
        var failure = indicator.health();
        assertThat(failure.getStatus().getCode()).isEqualTo("DOWN");
        assertThat(failure.getDetails()).isEmpty();
        verify(connection, times(2)).isValid(2);
        verify(connection, times(2)).close();
        verifyNoMoreInteractions(connection);
    }
}
