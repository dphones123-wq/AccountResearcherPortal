# Keep the old Account Researcher URL working

Use one portal and make the old URL forward to it. These files are for the
`dbarrett-art` GitHub account only; they aren't part of the current portal build.

## Publish the forward from the old account

1. Sign in to GitHub as `dbarrett-art`. Go to [New repository](https://github.com/new),
   select the owner **dbarrett-art**, and create a **public** repository named
   **AccountResearcherPortal**. Check **Add a README file** to initialise `main`.
   If the repository already exists under that account, use it rather than following
   the old repository link to the new owner.
2. In that repository, select **Add file → Upload files**. Upload the
   [`index.html`](index.html) and [`404.html`](404.html) from this folder to
   the repository root, not into a subfolder. Commit to `main`.
3. Go to **Settings → Pages**. Under **Build and deployment**, choose
   **Deploy from a branch** and set the branch to **main**, folder **/ (root)**.
   Click **Save** and wait for Pages to show the published URL.
4. Open [the old address](https://dbarrett-art.github.io/AccountResearcherPortal/)
   and an old deep link such as
   [`/my-briefs`](https://dbarrett-art.github.io/AccountResearcherPortal/my-briefs).
   Both should take you to the new host. Bookmarks and magic-link callbacks
   retain their path, query and fragment. Browser sessions don't move between
   origins, so users might need to sign in again.

## Verify sign-in on the new host

- In the Supabase dashboard, go to **Authentication → URL Configuration**. Set
  **Site URL** to `https://dphones123-wq.github.io/AccountResearcherPortal/`
  and add that exact URL to **Redirect URLs**. If keeping compatibility with
  links already pointing to the old host, retain the old entries
  `https://dbarrett-art.github.io/AccountResearcherPortal/` and
  `https://dbarrett-art.github.io/AccountResearcherPortal` during the transition.
- Deploy the updated portal, Worker and Supabase `create-user` Edge Function
  only after approval. The Worker must allow the new origin
  `https://dphones123-wq.github.io` (without the repository path).
- Open the old URL in a private browser window, then request a fresh magic link
  from the new portal. Verify that it signs you in on the new host and that
  authenticated Worker-backed requests succeed.
