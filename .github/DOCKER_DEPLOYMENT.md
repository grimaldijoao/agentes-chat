# Docker images from main

The `Docker from main` workflow builds the app on GitHub's runner after each push to `main` in this fork. If a commit has no run, open **Actions → Docker from main → Run workflow** and select `main`. It publishes a commit-tagged image to GitHub Container Registry and records its digest in the build summary.

Before enabling the production job:

1. Create the `production` environment in repository settings. Require the production operator as a reviewer, restrict deployment branches to `main`, and disable administrator bypass. Keep self-review available if the sole operator also pushes to `main`.
2. Provision a dedicated deployment SSH key and a server-side forced command for that key. Restrict the key to deployment, with no forwarding or interactive shell. The handler must accept only `deploy-agentes-image ghcr.io/grimaldijoao/agentes-chat/agentes@sha256:<64 lowercase hex characters>`, including validation on the server. Give the host read access to the package if it is private.
3. Verify the handler against the host's actual Compose project. It must pull the supplied digest, persist the app image pin, recreate only the app service, and exit successfully only after the app is healthy. The repository's Compose file supports `AGENTES_IMAGE` and includes a Docker health check. Keep the prior image reference and follow the existing production approval process for rollback, including checking migration compatibility.
4. Put `PRODUCTION_SSH_TARGET`, `PRODUCTION_SSH_KEY`, and `PRODUCTION_SSH_KNOWN_HOSTS` in the protected environment's secrets. Use the actual pinned server host key. Set the repository Actions variable `PRODUCTION_DEPLOY_ENABLED` to `true` only after the protection rules and server command are verified.

Review the latest run under Actions after its build succeeds. Approving its `production` job authorizes that run's digest. If `main` moved while approval was pending, the job fails before connecting to the server. After the first approved rollout, check the site's `/api/health` and verify the running container uses the approved digest.
