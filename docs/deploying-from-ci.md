# Deploy from CI

`@ignitify/sdk/deploy` uploads a task folder, waits for the build and tells you if the code is live. It needs no CLI and no build tools of the task's language: Ignitify builds the code.

```js
// scripts/deploy.mjs
import { Ignitify } from '@ignitify/sdk';
import { deploy } from '@ignitify/sdk/deploy';

const ignitify = new Ignitify(); // reads IGNITIFY_API_KEY

const { deployment, serving } = await deploy(ignitify, {
  dir: 'tasks/resize-image',
  onWarning: (warning) => console.warn(warning),
});
console.log(`${deployment.task_slug} ${deployment.resource_id}`);
if (!serving) throw new Error('the build is ready, but another deployment is live');
```

An error stops the script with exit code 1, so the CI job fails.

## The folder

The folder and its `task.yaml` are the only definition of the task. It needs:

- `task.yaml` with the `slug` of the task,
- the code, with the entry file,
- the lockfile of the runtime, for example `package-lock.json`.

Files such as `.env` and `node_modules` are never uploaded. To leave out more, add a `.ignitifyignore` file. The limit of an upload is 64 MiB.

> [!IMPORTANT]
> **Key files are uploaded.** A file such as `server.pem`, `tls.key` or `id_rsa` goes into the upload and into the image of the task. You only get a warning. List such files in `.ignitifyignore`, and give a private key to the task as a [secret](../examples/16-secrets.ts).

`onWarning` gets each warning before anything is sent: an excluded `.env`, or a file that looks like a private key. So you see it also when the upload is refused or the build fails. The deploy waits for `onWarning`, and what it throws stops the deploy. The texts can change, so do not decide on their words. `accepted.warnings` has the same texts after an upload. A warning can name the CLI command `secret:set`; from code, `secrets.set` does the same.

When the folder cannot be uploaded, you get a `SourceError` with every problem in `problems`, and nothing was sent. The SDK checks only what it must: the server checks `task.yaml`.

### Schedules, callback and webhook

`task.yaml` can also declare when the task runs (`schedules`), who is told when a run ends (`on_finish`), and an address that starts it (`webhook`). One deploy then sets all of them: see [the file](../examples/tasks/nightly-aggregate/task.yaml) and [the script](../examples/18-deploy-task-yaml-keys.ts).

> [!NOTE]
> These three keys, and `run.deadline_sec`, are **not released yet**. Until then a deploy that has them is refused with a 400.

## The key

Give CI its own key. The workspace owner makes it with the CLI:

```sh
ignitify group:create deployers --permissions tasks.read,deployments.read,deployments.write
ignitify user:create ci
ignitify group:add-user deployers ci
ignitify key:create --user ci --label deploy --out ./ci.key
```

| For                                                   | The key also needs |
| :---------------------------------------------------- | :----------------- |
| `createTask: true`: create a task that does not exist | `tasks.write`      |
| `schedules` in `task.yaml`, also to take them out     | `schedules.write`  |
| `on_finish` or `webhook` in `task.yaml`               | `hooks.write`      |

Keep the key in the secret store of your CI system and give it to the deploy step only, as `IGNITIFY_API_KEY`. Do not run the step for code that you do not trust, for example a pull request from a fork.

## One example: GitHub Actions

Other CI systems work the same way: install, then run the script with the key in its environment.

```yaml
name: Deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
# One deploy at a time: the last build to end is the one that is live.
concurrency: deploy-resize-image
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7 # better: the commit SHA of a release
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci
      - run: node scripts/deploy.mjs
        env:
          IGNITIFY_API_KEY: ${{ secrets.IGNITIFY_API_KEY }}
```

## Is it live?

`serving` is `false` when another deployment serves the task. Treat this as "not live". It happens when:

- another job ended its build later than yours,
- the same code was built before, and a newer deployment came after it. An upload of equal content is not built again (`accepted.reused` is `true`), so it does not become the newest. To go back to it on purpose, see [example 19](../examples/19-deployments.ts).

## When it fails

| Error                                                                                                              | Meaning                                                             | What to read                         |
| :----------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------ | :----------------------------------- |
| `SourceError`                                                                                                      | The folder cannot be uploaded. Nothing was sent                     | `problems`                           |
| `ApiError` 404 `task-not-found`                                                                                    | The task does not exist                                             | Create it, or set `createTask`       |
| `ApiError` 403 `permission-denied`                                                                                 | The key may not do this                                             | `body.needed`: the permission        |
| `ApiError` `capability-denied`, `ceiling-exceeded`                                                                 | The plan does not include what `task.yaml` asks for                 | `message`                            |
| `ApiError` 402                                                                                                     | The workspace has no credit for a build                             | Tell the owner                       |
| `ApiError` 400                                                                                                     | The server refuses something in `task.yaml`, or a secret is missing | `message`, and `body.field` when set |
| `ApiError` 429 `schedule-quota`, `webhook-quota`, `deployment-quota`, `image-store-quota`, `monthly-compute-quota` | A limit of the plan is reached                                      | `body.limit`, `body.observed`        |
| `ApiError` 429 `deployment-rate-quota`                                                                             | Too many deploys in a short time                                    | `retryAfterMs`                       |
| `BuildFailedError`                                                                                                 | The build failed, or a limit of the plan was reached while it ran   | `deployment.failure_reason`, `log`   |
| `WaitTimeoutError`                                                                                                 | The build still goes on after `maxWaitMs` (15 minutes)              | `id`: wait again                     |

- **The secrets that `on_finish` and `webhook` name must exist before the deploy,** at least 32 characters each. Else the deploy is a 400 that names the secret.
- Schedules, the callback and the webhook change only when the build is ready. A failed build changes none of them.
- Each SDK error after the upload has the deployment in `error.id`.

## Run it again

You can run a deploy again after any error. The server finds equal content and does not build it twice, so the SDK also repeats an upload when an answer was lost.

A repeat counts against the deploy rate of your plan before the content is compared. So it can end with a 429 `deployment-rate-quota`, although the first upload worked: `mayHaveApplied` is then `true`. Run the same deploy again after `retryAfterMs`.

## Upload and wait in two steps

`startDeploy` returns when the upload was accepted. Another job can wait with the id:

```ts
import { Ignitify } from '@ignitify/sdk';
import { startDeploy } from '@ignitify/sdk/deploy';

const ignitify = new Ignitify();

const { deployment_id } = await startDeploy(ignitify, { dir: 'tasks/resize-image' });
const deployment = await ignitify.deployments.wait(deployment_id, { maxWaitMs: 20 * 60_000 });
const live = await ignitify.deployments.current(deployment.task_id);
console.log(live.id === deployment.id ? 'live' : 'not live');
```

`timeoutMs` is the limit of one try. For the upload it is 5 minutes when you give none.

## More

Examples: [deploy from CI](../examples/17-deploy-from-ci.ts) · [a task with schedules, a callback and a webhook](../examples/18-deploy-task-yaml-keys.ts)
