# Local Copilot

Copilot answers four preset requests about a selected project. It summarizes progress, suggests tasks, recommends priorities, and identifies recorded blockers. It is available to workspace owners, editors, and viewers.

## Start the model

Use the [local identity sandbox](IDENTITY.md) environment and its Bash session. Run the following from the repository root. Keep the same Compose project name and credentials if the sandbox already exists.

```bash
hq_copilot() { hq_identity -f docker-compose.copilot.yml "$@"; }

# Download the default local model into the sandbox's model volume once.
hq_copilot run --rm --no-deps ollama-download

# Run the database setup in the identity guide first if this is a new sandbox.
hq_copilot up -d --build --wait
```

Open [Project HQ](http://localhost:3080), sign in, select a workspace, and choose **Copilot**. Pick a project and a request. **Recorded facts** come directly from the database. **AI response** is generated text, and **Context used** shows which project and task records informed the response. The first answer can take longer on CPU while the model loads. The default Qwen 2.5 1.5B model download is about 986 MB, in addition to the Ollama container image. The existing app still starts with the identity Compose files alone, with Copilot turned off. [Model details](https://ollama.com/library/qwen2.5) · [Ollama Docker documentation](https://docs.ollama.com/docker)

Run `hq_copilot stop` to stop the sandbox while keeping its volumes. Set `PROJECT_HQ_COPILOT_MODEL` before downloading and starting if you want to use a different compatible local Ollama model.

## How the request works

The server checks your session, request origin, workspace membership, and project ID before reading data. For a summary the model receives the project name and description, and the app displays the recorded next action directly from the database when present. The other requests use up to 16 tasks from that project, with open and blocked tasks first. The server chooses fields relevant to each request, such as due dates and priorities when ranking tasks. It omits account identifiers, assignee names, and document links.

The download container connects to the model registry during setup. The separate inference container has no published port and runs on an internal Docker network with cloud features disabled. The app sends one request per answer and does not store conversation history. It gives the model no tools, and answers appear as plain text. Review suggestions before acting on them. Document retrieval and autonomous actions remain deferred. [Ollama local-only settings](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features)
