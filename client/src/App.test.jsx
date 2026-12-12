import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App';

describe('App', () => {
  it('renders the foundation placeholder', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /operations, clearly tracked/i })).toBeVisible();
    expect(screen.getByText(/foundation phase/i)).toBeVisible();
  });
});
