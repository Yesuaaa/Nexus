# Commit messages

Use a short message with an optional scope.

```text
<type>(<scope>): <summary>
```

| Type                                | Use for                                                 |
| ----------------------------------- | ------------------------------------------------------- |
| `feat`, `fix`, `hotfix`             | New behavior, bug fixes, and urgent production fixes    |
| `refactor`, `perf`, `style`         | Code structure, performance, and formatting             |
| `docs`, `test`                      | Documentation and test coverage                         |
| `build`, `ci`, `setup`, `chore`     | Build tooling, automation, setup, and maintenance       |
| `revert`, `release`, `merge`, `wip` | Reverts, releases, merges, and work-in-progress commits |

Use an imperative summary such as `fix(auth): preserve the session during network retries`. Use the body for context or migration details and a footer for `BREAKING CHANGE:` or issue references.
