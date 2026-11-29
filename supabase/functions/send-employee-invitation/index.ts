import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] || char);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const mailFrom = Deno.env.get("MAIL_FROM");
    if (!supabaseUrl || !anonKey) return json({ error: "Server configuration is incomplete" }, 500);
    if (!resendKey || !mailFrom) {
      return json({
        email_sent: false,
        reason: "Resend is not fully configured. Add RESEND_API_KEY and MAIL_FROM to Supabase Edge Function secrets.",
      }, 503);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "Unauthorized" }, 401);

    const payload = await req.json().catch(() => ({}));
    const employeeId = payload?.employee_id;
    if (typeof employeeId !== "string" || !/^[0-9a-f-]{36}$/i.test(employeeId)) {
      return json({ error: "A valid employee_id is required" }, 400);
    }

    const { data: actor, error: actorError } = await userClient
      .from("profiles")
      .select("id, company_id, role")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (actorError || !actor || actor.role !== "hr") {
      return json({ error: "Only HR users can send employee invitations" }, 403);
    }

    const { data: employee, error: employeeError } = await userClient
      .from("employees")
      .select("id, company_id, full_name, profile_id, is_active")
      .eq("id", employeeId)
      .eq("company_id", actor.company_id)
      .maybeSingle();
    if (employeeError || !employee) return json({ error: "Employee not found" }, 404);
    if (employee.profile_id) {
      return json({ email_sent: false, reason: "This employee account is already linked." }, 409);
    }

    const { data: invitation, error: invitationError } = await userClient
      .from("company_invitations")
      .select("email, full_name, role, accepted_at")
      .eq("company_id", actor.company_id)
      .eq("employee_id", employee.id)
      .eq("role", "employee")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (invitationError || !invitation) return json({ error: "Pending employee invitation not found" }, 404);
    if (invitation.accepted_at) {
      return json({ email_sent: false, reason: "This invitation has already been accepted." }, 409);
    }

    const appUrl = "https://weedinginvite9-cloud.github.io/HR/";
    const employeeName = escapeHtml(invitation.full_name || employee.full_name);
    const safeEmail = escapeHtml(invitation.email);
    const subject = "دعوة للانضمام إلى نظام الموارد البشرية";
    const html = `
      <div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.9;color:#172033;max-width:600px;margin:auto">
        <h2 style="color:#4338ca">مرحباً ${employeeName}</h2>
        <p>تمت دعوتك للانضمام إلى حساب شركتك على نظام الموارد البشرية.</p>
        <p>البريد المسجل للدعوة: <strong>${safeEmail}</strong></p>
        <p>لإنشاء حسابك:</p>
        <ol>
          <li>افتح رابط النظام.</li>
          <li>اختر «إنشاء حساب» ثم «الانضمام بدعوة».</li>
          <li>استخدم نفس البريد المذكور أعلاه وأنشئ كلمة مرور.</li>
          <li>أكد بريدك الإلكتروني عند طلب ذلك، ثم سجّل الدخول.</li>
        </ol>
        <p><a href="${appUrl}" style="display:inline-block;background:#4f46e5;color:white;text-decoration:none;padding:12px 22px;border-radius:8px">فتح نظام الموارد البشرية</a></p>
        <p style="font-size:12px;color:#64748b">إذا لم تكن تتوقع هذه الدعوة، يمكنك تجاهل الرسالة.</p>
      </div>`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [invitation.email],
        subject,
        html,
        text: `تمت دعوتك للانضمام إلى نظام الموارد البشرية. استخدم البريد ${invitation.email}، ثم افتح ${appUrl} واختر «الانضمام بدعوة».`,
      }),
    });

    if (!response.ok) {
      const providerMessage = await response.text();
      console.error("Resend rejected employee invitation:", response.status, providerMessage);
      return json({ email_sent: false, reason: "The email provider rejected the invitation. Check the Resend sender domain and API key." }, 502);
    }

    return json({ email_sent: true });
  } catch (error) {
    console.error("Employee invitation error:", error);
    return json({ email_sent: false, error: "Unexpected invitation error" }, 500);
  }
});
