import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';

import CommentSection from './CommentSection';
import { renderWithProviders } from '../test/renderWithProviders';
import * as commentApi from '../services/commentApi';

vi.mock('../services/authApi', async () => {
  const { setAccessToken } = await import('../auth/tokenStore');
  return {
    restoreSession: vi.fn(async () => {
      setAccessToken('token');
      return {
        user: { id: 'user-1' },
        capabilities: {
          memberships: [],
          isPlatformAdmin: false,
          technicianProfile: null,
        },
      };
    }),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    fetchMe: vi.fn(),
  };
});

vi.mock('../services/organizationApi', () => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  archive: vi.fn(),
}));

vi.mock('../services/membershipApi', () => ({
  list: vi.fn(),
  changeRole: vi.fn(),
  remove: vi.fn(),
  transferOwnership: vi.fn(),
}));

vi.mock('../services/commentApi', () => ({
  MAX_COMMENT_LENGTH: 2000,
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  listAssigned: vi.fn(),
  createAssigned: vi.fn(),
  updateAssigned: vi.fn(),
  removeAssigned: vi.fn(),
}));

const createdAt = '2026-01-01T10:00:00.000Z';
const ownComment = {
  id: 'c1',
  organizationId: 'org-1',
  issueId: 'issue-1',
  authorId: 'user-1',
  authorRole: 'OWNER',
  author: { id: 'user-1', name: 'You' },
  content: 'My comment',
  editedAt: null,
  createdAt,
  updatedAt: createdAt,
};
const otherComment = {
  ...ownComment,
  id: 'c2',
  authorId: 'user-2',
  authorRole: 'REPORTER',
  author: { id: 'user-2', name: 'Ada Reporter' },
  content: 'Other comment',
};

function emptyPage(overrides = {}) {
  return { items: [], page: 1, limit: 20, total: 0, totalPages: 0, ...overrides };
}

function renderSection(props = {}) {
  return renderWithProviders(
    <CommentSection organizationId="org-1" issueId="issue-1" {...props} />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  commentApi.list.mockResolvedValue(emptyPage());
  commentApi.listAssigned.mockResolvedValue(emptyPage());
  commentApi.create.mockResolvedValue({ ...ownComment, id: 'c3', content: 'New comment' });
  commentApi.createAssigned.mockResolvedValue({ ...ownComment, id: 'c3', content: 'New comment' });
  commentApi.update.mockResolvedValue({
    ...ownComment,
    content: 'Edited text',
    editedAt: '2026-01-02T10:00:00.000Z',
  });
  commentApi.updateAssigned.mockResolvedValue({ ...ownComment, content: 'Edited text' });
  commentApi.remove.mockResolvedValue({ id: 'c1' });
  commentApi.removeAssigned.mockResolvedValue({ id: 'c1' });
});

describe('CommentSection', () => {
  it('renders comments with author, content, timestamp and edited indicator', async () => {
    commentApi.list.mockResolvedValue(
      emptyPage({
        items: [{ ...ownComment, editedAt: '2026-01-02T10:00:00.000Z' }, otherComment],
        total: 2,
      }),
    );
    const { container } = renderSection();

    expect(await screen.findByText('My comment')).toBeVisible();
    expect(screen.getByText('You')).toBeVisible();
    expect(screen.getByText('Ada Reporter')).toBeVisible();
    expect(screen.getByText('Other comment')).toBeVisible();
    expect(screen.getByText('(edited)')).toBeVisible();
    expect(container.querySelector('time')).toHaveAttribute('datetime', createdAt);
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('shows comments in the order supplied by the chronological listing', async () => {
    commentApi.list.mockResolvedValue(emptyPage({ items: [ownComment, otherComment], total: 2 }));
    renderSection();
    await screen.findByText('My comment');

    const articles = screen.getAllByRole('article');
    expect(articles[0]).toHaveTextContent('My comment');
    expect(articles[1]).toHaveTextContent('Other comment');
  });

  it('shows a loading state while comments are requested', () => {
    commentApi.list.mockReturnValueOnce(new Promise(() => {}));
    renderSection();
    expect(screen.getByText('Loading comments…')).toBeVisible();
  });

  it('shows an empty state when an issue has no comments', async () => {
    renderSection();
    expect(await screen.findByText('No comments yet')).toBeVisible();
  });

  it('adds a comment and clears the textarea after success', async () => {
    renderSection();
    await screen.findByText('No comments yet');

    fireEvent.change(screen.getByLabelText('Add a comment'), {
      target: { value: 'New comment' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));

    await waitFor(() =>
      expect(commentApi.create).toHaveBeenCalledWith('org-1', 'issue-1', 'New comment'),
    );
    expect(await screen.findByText('New comment')).toBeVisible();
    expect(screen.getByLabelText('Add a comment')).toHaveValue('');
  });

  it('shows validation feedback for empty and oversized comments without calling the API', async () => {
    renderSection();
    await screen.findByText('No comments yet');

    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    expect(await screen.findByText('Comment cannot be empty.')).toBeVisible();
    expect(commentApi.create).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Add a comment'), {
      target: { value: 'x'.repeat(2001) },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    expect(await screen.findByText('Comment must be 2000 characters or fewer.')).toBeVisible();
    expect(commentApi.create).not.toHaveBeenCalled();
  });

  it('lets the author edit a comment and updates the UI', async () => {
    commentApi.list.mockResolvedValue(emptyPage({ items: [ownComment], total: 1 }));
    renderSection();
    await screen.findByText('My comment');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(await screen.findByLabelText('Edit comment'), {
      target: { value: 'Edited text' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save comment' }));

    await waitFor(() =>
      expect(commentApi.update).toHaveBeenCalledWith('org-1', 'issue-1', 'c1', 'Edited text'),
    );
    expect(await screen.findByText('Edited text')).toBeVisible();
    expect(screen.getByText('(edited)')).toBeVisible();
  });

  it('asks for confirmation before deleting and removes the comment', async () => {
    commentApi.list.mockResolvedValue(emptyPage({ items: [ownComment], total: 1 }));
    renderSection();
    await screen.findByText('My comment');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('dialog', { name: 'Delete comment' })).toBeVisible();
    expect(commentApi.remove).not.toHaveBeenCalled();

    const confirmButtons = screen.getAllByRole('button', { name: 'Delete comment' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => expect(commentApi.remove).toHaveBeenCalledWith('org-1', 'issue-1', 'c1'));
    await waitFor(() => expect(screen.queryByText('My comment')).not.toBeInTheDocument());
  });

  it('shows edit and delete actions only for the authenticated author', async () => {
    commentApi.list.mockResolvedValue(emptyPage({ items: [ownComment, otherComment], total: 2 }));
    renderSection();
    await screen.findByText('Other comment');

    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(1);
  });

  it('shows a meaningful error and preserves typed content when posting fails', async () => {
    commentApi.create.mockRejectedValueOnce({ code: 'FORBIDDEN', message: 'Forbidden' });
    renderSection();
    await screen.findByText('No comments yet');

    fireEvent.change(screen.getByLabelText('Add a comment'), {
      target: { value: 'Keep my text' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to perform this action.',
    );
    expect(screen.getByLabelText('Add a comment')).toHaveValue('Keep my text');
  });

  it('uses API validation details, network and server messages for failures', async () => {
    commentApi.create
      .mockRejectedValueOnce({
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: { content: ['Comment cannot be empty'] },
      })
      .mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Network Error' })
      .mockRejectedValueOnce({ code: 'INTERNAL', status: 500, message: 'Internal server error' });

    renderSection();
    await screen.findByText('No comments yet');
    const textarea = screen.getByLabelText('Add a comment');
    const post = () => fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));

    fireEvent.change(textarea, { target: { value: 'first attempt' } });
    post();
    expect(await screen.findByText('Comment cannot be empty')).toBeVisible();

    fireEvent.change(textarea, { target: { value: 'second attempt' } });
    post();
    expect(
      await screen.findByText('Unable to connect. Check your connection and try again.'),
    ).toBeVisible();

    fireEvent.change(textarea, { target: { value: 'third attempt' } });
    post();
    expect(
      await screen.findByText('Something went wrong on our side. Please try again.'),
    ).toBeVisible();
  });

  it('prevents duplicate submissions from rapid repeated clicks', async () => {
    let resolveCreate;
    commentApi.create.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    renderSection();
    await screen.findByText('No comments yet');

    fireEvent.change(screen.getByLabelText('Add a comment'), { target: { value: 'Only once' } });
    const post = screen.getByRole('button', { name: 'Post comment' });
    fireEvent.click(post);
    fireEvent.click(post);
    expect(commentApi.create).toHaveBeenCalledTimes(1);

    resolveCreate({ ...ownComment, id: 'c9', content: 'Only once' });
    expect(await screen.findByText('Only once')).toBeVisible();
  });

  it('uses technician-scoped endpoints when the scope is technician', async () => {
    renderSection({ scope: 'technician', organizationId: undefined });
    await screen.findByText('No comments yet');
    expect(commentApi.listAssigned).toHaveBeenCalledWith('issue-1', { page: 1, limit: 20 });
    expect(commentApi.list).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Add a comment'), { target: { value: 'Tech note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }));
    await waitFor(() =>
      expect(commentApi.createAssigned).toHaveBeenCalledWith('issue-1', 'Tech note'),
    );
  });

  it('loads additional pages on demand', async () => {
    commentApi.list
      .mockResolvedValueOnce(
        emptyPage({ items: [ownComment], page: 1, limit: 1, total: 2, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        emptyPage({ items: [otherComment], page: 2, limit: 1, total: 2, totalPages: 2 }),
      );
    renderSection();
    await screen.findByText('My comment');

    fireEvent.click(screen.getByRole('button', { name: 'Load more comments' }));
    expect(await screen.findByText('Other comment')).toBeVisible();
    expect(commentApi.list).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Load more comments' })).not.toBeInTheDocument();
  });

  it('shows a list error with retry', async () => {
    commentApi.list.mockRejectedValueOnce({ code: 'NETWORK_ERROR', message: 'Network Error' });
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to connect. Check your connection and try again.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(commentApi.list).toHaveBeenCalledTimes(2));
  });
});
