// Supabase "Send SMS" auth hook -> MSG91 (Indian DLT-registered SMS).
// Supabase calls this function with the OTP; we deliver it through MSG91.
//
// Secrets (supabase secrets set ...):
//   SEND_SMS_HOOK_SECRET   the hook secret Supabase shows when you enable the hook (v1,whsec_...)
//   MSG91_AUTH_KEY         MSG91 > API > Auth key
//   MSG91_TEMPLATE_ID      the DLT-approved OTP template in MSG91 (must contain the ##otp## variable)
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";

Deno.serve(async (req) => {
  const payload = await req.text();
  const secret = (Deno.env.get("SEND_SMS_HOOK_SECRET") ?? "").replace("v1,whsec_", "");
  let body: { user: { phone: string }; sms: { otp: string } };
  try {
    body = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as typeof body;
  } catch {
    return new Response(JSON.stringify({ error: { http_code: 401, message: "bad signature" } }), { status: 401 });
  }

  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey: Deno.env.get("MSG91_AUTH_KEY") ?? "", "content-type": "application/json" },
    body: JSON.stringify({
      template_id: Deno.env.get("MSG91_TEMPLATE_ID"),
      short_url: "0",
      recipients: [{ mobiles: body.user.phone.replace(/\D/g, ""), otp: body.sms.otp }],
    }),
  });
  if (!res.ok) {
    return new Response(JSON.stringify({ error: { http_code: 502, message: `MSG91 error ${res.status}` } }), { status: 502 });
  }
  return new Response("{}", { headers: { "content-type": "application/json" } });
});
