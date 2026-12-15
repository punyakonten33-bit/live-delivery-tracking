// Supabase Edge Function: create-driver
// Creates a driver Auth user, Profile, Driver record, and Audit Log securely
// using SUPABASE_SERVICE_ROLE_KEY on the server side.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: callerErr,
    } = await callerClient.auth.getUser();

    if (callerErr || !caller) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('company_id, role')
      .eq('id', caller.id)
      .single();

    if (!callerProfile || !['owner', 'admin'].includes(callerProfile.role)) {
      return new Response(JSON.stringify({ error: 'Forbidden: Owner/Admin only' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { full_name, email, password, phone, driver_code, address, license_number } = body;

    if (!full_name || !email || !password || !driver_code) {
      return new Response(
        JSON.stringify({ error: 'Nama, email, password, dan kode driver wajib diisi.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: createdAuth, error: authErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role: 'driver' },
    });

    if (authErr || !createdAuth.user) {
      return new Response(JSON.stringify({ error: authErr?.message ?? 'Gagal membuat akun' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userId = createdAuth.user.id;

    const { error: profErr } = await adminClient.from('profiles').insert({
      id: userId,
      company_id: callerProfile.company_id,
      full_name,
      email,
      phone: phone || null,
      role: 'driver',
      is_active: true,
    });

    if (profErr) {
      await adminClient.auth.admin.deleteUser(userId);
      return new Response(JSON.stringify({ error: profErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: driver, error: drvErr } = await adminClient
      .from('drivers')
      .insert({
        company_id: callerProfile.company_id,
        profile_id: userId,
        driver_code,
        address: address || null,
        license_number: license_number || null,
        account_status: 'active',
      })
      .select('*, profile:profiles(*)')
      .single();

    if (drvErr) {
      await adminClient.auth.admin.deleteUser(userId);
      return new Response(JSON.stringify({ error: drvErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await adminClient.from('audit_logs').insert({
      company_id: callerProfile.company_id,
      actor_id: caller.id,
      action: 'CREATE_DRIVER',
      entity_type: 'driver',
      entity_id: driver.id,
      metadata: { driver_code, email },
    });

    return new Response(JSON.stringify({ driver }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
