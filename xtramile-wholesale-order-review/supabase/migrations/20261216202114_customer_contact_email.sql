-- Keep the retailer's editable contact address separate from the verified login.
-- NULL retains the existing default: the account email is also the contact email.
alter table public.customers add column contact_email text
  constraint customers_contact_email_format check (
    contact_email is null or (
      char_length(contact_email) <= 254
      and contact_email = lower(btrim(contact_email))
      and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    )
  );
