-- Test account: a ready-made, confirmed login whose team holds the sample records.
-- Run after the other two files (SQL Editor > paste > Run). Running it again resets the account:
-- the password, the name, and the team's records go back to the samples.
--
--   Email:    test@example.com
--   Password: PlantTest-2026
--
-- The team is created with {"seedSamples": true} in place of records; the app replaces that with its
-- sample records (12 fictional employees, 10 courses) the first time someone opens it.
-- The test team has no team code, so nobody can join it, and the test user is an editor, not an owner.
-- Anyone who knows these details can log in and change the test team's sample records, never other teams.

do $$
declare
  v_email    text := 'test@example.com';
  v_password text := 'PlantTest-2026';
  v_meta     jsonb := '{"name": "Test Account", "test": true}';
  v_user     uuid;
  v_team     uuid;
begin
  select id into v_user from auth.users where lower(email) = v_email;

  if v_user is null then
    v_user := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      email_change_token_current, reauthentication_token, phone_change, phone_change_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated', v_email,
      extensions.crypt(v_password, extensions.gen_salt('bf')), now(),
      '{"provider": "email", "providers": ["email"]}', v_meta, now(), now(),
      '', '', '', '', '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_user, v_user::text,
            jsonb_build_object('sub', v_user::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now());
  else
    update auth.users
       set encrypted_password = extensions.crypt(v_password, extensions.gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           raw_user_meta_data = v_meta,
           banned_until = null,
           updated_at = now()
     where id = v_user;
  end if;

  select workspace_id into v_team from public.workspace_members where user_id = v_user limit 1;
  if v_team is null then
    insert into public.workspaces (name, join_code, data, updated_by)
    values ('Test Team (sample records)', null, '{"seedSamples": true}', v_user)
    returning id into v_team;
    insert into public.workspace_members (workspace_id, user_id, role) values (v_team, v_user, 'editor');
  else
    update public.workspaces set name = 'Test Team (sample records)', join_code = null, data = '{"seedSamples": true}'
     where id = v_team;
    update public.workspace_members set role = 'editor' where workspace_id = v_team and user_id = v_user;
  end if;
end $$;
