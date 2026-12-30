/** What is waiting for an admin, counted the same way as the tabs on the Admin page. */
export type Waiting = { signups: number; adminRequests: number; messages: number; posts: number; volunteers: number; help: number };

export const NONE: Waiting = { signups: 0, adminRequests: 0, messages: 0, posts: 0, volunteers: 0, help: 0 };

type Lists = {
  members?: { role: string }[];
  feedback?: { kind: string; status: string }[];
  posts?: unknown[];
  volunteers?: unknown[];
  help?: { status: string }[];
};

/** A list that couldn't be loaded keeps its earlier count, so a slow network never looks like "nothing waiting". */
export function countWaiting(l: Lists, was: Waiting = NONE): Waiting {
  const open = l.feedback?.filter((f) => f.status === "open");
  const asks = open?.filter((f) => f.kind === "admin_request").length;
  return {
    signups: l.members?.filter((m) => m.role === "pending").length ?? was.signups,
    adminRequests: asks ?? was.adminRequests,
    messages: open ? open.length - (asks ?? 0) : was.messages,
    posts: l.posts?.length ?? was.posts,
    volunteers: l.volunteers?.length ?? was.volunteers,
    help: l.help?.filter((h) => h.status === "pending").length ?? was.help,
  };
}

export const total = (w: Waiting) => Object.values(w).reduce((a, b) => a + b, 0);
