# Verify the Knowledge Hub locally

Use the [local Keycloak and PostgreSQL sandbox](IDENTITY.md) with a fresh Compose project name and disposable accounts. After migration, Alembic should report `0013 (head)`. The Knowledge Hub works with no AI provider configured.

1. Open **Knowledge** and create an idea, research item, and decision. Add a project and tags. Set an idea category or research type. Use the library filters, then search the workspace header by a tag, category, and a phrase in a decision's context.
2. In the record editor, enter a heading, a list, and bold text in a body field. Click its **Preview** button, save, and reopen the record to verify the source survived. Try `<script>example()</script>` and a `javascript:` link. The preview displays these as text. It supports headings, lists, bold, inline and fenced code, and HTTP or HTTPS links.
3. Open a knowledge record and select **Bookmark record**. Close it and enable **My bookmarks** in the library. Use two accounts in the same workspace to verify that bookmarks are private. Viewers can maintain their own bookmarks.
4. Find a nearby record using **Find a related record**, select **Link**, and follow it to the target. The relationship appears from each endpoint. Editors and owners can link or unlink records in their workspace.
5. Upload a synthetic Markdown, text, PDF, PNG, or JPEG file under 5 MiB. Download it and check that the contents match. Try a renamed file with a mismatched extension and an oversized file. The workspace allows up to 50 MiB of attachments in its database. Files download as attachments. This local implementation performs size and basic content checks and includes no malware scanner or attachment text indexing.
6. Download one record as Markdown. As the owner, use **Export workspace** in the Knowledge library. Open the ZIP locally and inspect `workspace.json` and the attachment paths. The export contains workspace project records, checklists, links, and files. Credentials, sessions, private bookmarks, and Copilot histories are excluded.
7. Add a second account as a viewer. Verify it can read records and download shared attachments or Markdown, while edit, upload, unlink, and bulk export are unavailable. Switch to an independent workspace and verify that the first workspace's records and files cannot be loaded.
8. Repeat the library, preview, bookmark, link, attachment, and export checks at **360 × 800** via **Menu → Knowledge**.

Stop the sandbox with `hq_identity stop` to retain its database and volumes.
