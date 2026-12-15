import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import JoinForm from "./JoinForm";

export default async function PendingPage() {
  const { user, member } = await getSession();
  if (!user) redirect("/login");
  if (member && (member.role === "member" || member.role === "admin")) redirect("/");

  if (member?.role === "blocked") {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Access not allowed</h1>
        <p className="mt-2 text-sm text-stone-600">Please contact a family admin if you think this is a mistake.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-bold">મંજૂરી બાકી · Waiting for approval</h1>
      <p className="mt-2 text-sm text-stone-600">
        Your number ({user.phone ? "+" + user.phone : "unknown"}) is not in the family lists yet, so a family admin
        needs to approve you. Tell them who you are below.
      </p>
      {member?.claimed_name ? (
        <p className="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">
          Request sent as <b>{member.claimed_name}</b>. You will get access once an admin approves it.
        </p>
      ) : (
        <JoinForm />
      )}
    </div>
  );
}
