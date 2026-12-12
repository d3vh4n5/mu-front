/** Votación, reacciones y comentarios de noticias (servidor y navegador). Copia de los tipos de la API. */

export type ReactionCode =
  | 'like' | 'dislike' | 'love' | 'haha' | 'wow' | 'sad' | 'angry' | 'fire' | 'party' | 'think';

export const REACTIONS: { code: ReactionCode; emoji: string; label: string }[] = [
  { code: 'like', emoji: '👍', label: 'Me gusta' },
  { code: 'dislike', emoji: '👎', label: 'No me gusta' },
  { code: 'love', emoji: '❤️', label: 'Me encanta' },
  { code: 'haha', emoji: '😂', label: 'Me divierte' },
  { code: 'wow', emoji: '😮', label: 'Me asombra' },
  { code: 'sad', emoji: '😢', label: 'Me entristece' },
  { code: 'angry', emoji: '😡', label: 'Me enoja' },
  { code: 'fire', emoji: '🔥', label: 'Fuego' },
  { code: 'party', emoji: '🎉', label: 'Festejo' },
  { code: 'think', emoji: '🤔', label: 'Me hace pensar' },
];

export type Eligibility = { ok: true } | { ok: false; reason: string };

export type PollState = {
  options: { id: number; label: string }[];
  closesAt: string | null;
  closed: boolean;
  requirements: {
    minAccountAgeDays: number;
    minResets: number;
    minOnlineHours: number;
    accountCreatedBefore: string | null;
  };
  myVote: number | null;
  eligibility: Eligibility | null;
  results: null | { total: number; counts: { optionId: number; votes: number }[] };
};

export type NewsComment = { id: number; character: string; body: string; createdAt: string; mine: boolean };

export type NewsInteractions = {
  newsId: number;
  reactions: null | { counts: Record<ReactionCode, number>; mine: ReactionCode | null };
  comments: null | { page: number; pages: number; total: number; items: NewsComment[] };
  poll: null | PollState;
  viewer: null | { isAdmin: boolean; characters: { name: string; resets: number }[] };
};

export type AdminPollVote = {
  id: number;
  account: string;
  optionId: number;
  optionLabel: string;
  createdAt: string;
  webIp: string | null;
  gameIp: string | null;
  annulled: boolean;
  annulledBy: string | null;
  annulledAt: string | null;
  suspicious: boolean;
};

export type AdminPoll = {
  newsId: number;
  closesAt: string | null;
  closed: boolean;
  total: number;
  annulled: number;
  counts: { optionId: number; label: string; votes: number }[];
  votes: AdminPollVote[];
};

/** Lo que manda el editor del admin en `poll`. */
export type NewsPollDto = {
  options: string[];
  closesAt: string | null;
  minAccountAgeDays: number;
  minResets: number;
  minOnlineHours: number;
};
