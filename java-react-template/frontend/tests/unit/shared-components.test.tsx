import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EmptyState } from '../../src/shared/components/empty-state/EmptyState';
import { ErrorState } from '../../src/shared/components/error-state/ErrorState';
import { IframeContainer } from '../../src/shared/components/iframe-container/IframeContainer';
import { LoadingState } from '../../src/shared/components/loading-state/LoadingState';
import { PageHeader } from '../../src/shared/components/page-header/PageHeader';

describe('shared components', () => {
  it('renders page header', () => {
    render(<PageHeader title="Page title" description="Page description" />);

    expect(screen.getByText('Page title')).toBeTruthy();
    expect(screen.getByText('Page description')).toBeTruthy();
  });

  it('renders loading, empty, and error states', () => {
    render(
      <>
        <LoadingState label="Loading app" />
        <EmptyState title="No data" />
        <ErrorState title="Failed" message="Something went wrong" />
      </>,
    );

    expect(screen.getByText('Loading app')).toBeTruthy();
    expect(screen.getByText('No data')).toBeTruthy();
    expect(screen.getByText('Failed')).toBeTruthy();
    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });

  it('renders iframe with sandbox and title', () => {
    render(<IframeContainer title="External app" src="https://example.com/embed" />);

    const iframe = screen.getByTitle('External app');
    expect(iframe).toHaveProperty('src', 'https://example.com/embed');
    expect(iframe.getAttribute('sandbox')).toContain('allow-scripts');
  });
});
