# Conversation export and restore

Skai has two different conversation export paths:

- **Chat → More → Export Markdown transcripts** downloads a readable `.md`
  transcript. It includes saved messages and attachment names, but not attachment
  contents. It is for reading and sharing; it is not an importable conversation
  archive.
- **Settings → Storage → Backup and restore** can export the **Chats** category
  in a portable `.skai-backup` file. Saved message attachments are included with
  saved conversations. Choose the same category during restore to preview what
  will be kept or replaced.

Unsent composer drafts and files staged on the Add button are stored separately
in this installation and are not included in either export. They do not appear
in the saved conversation history until sent.

Chat can also merge a portable JSON conversation archive or a legacy Skai
Electron `localStorage` export into this device's local conversation history.

1. In Chat, open **More → Import JSON chat archive…** and choose the `.json` file.
2. Review the archive name, number of new chats, duplicates, and ID conflicts.
3. Choose **Cancel** to leave history unchanged, or confirm the import.

Imports are local. Skai reads at most 25 MB of UTF-8 JSON. Preview does not
write to your conversation store. On confirmation, Skai merges new chats,
skips repeats, and assigns a new ID when an archive ID collides with a native
chat. Existing chats are never replaced. Legacy project IDs, instructions,
folder links, and file-context permissions are not transferred into native
projects.

The same archive can be imported again safely. Skai recognizes previously
imported source IDs and duplicate content, including chats that have since been
edited locally. Chat’s Markdown transcript export and JSON archive import are
separate formats; use **Settings → Storage → Backup and restore** for a portable
Skai workspace backup that can be restored in Skai.
