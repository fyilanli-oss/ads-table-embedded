import {execFileSync} from "node:child_process";

// A delivery can contain several approved changes. Keep the one-append rule
// at each commit, including changes later reverted or edited again.
export function verifyHistory({root, base, current, previous, file, parseChangedPaths, verifyRevision, verifyModel}) {
  const git = (...args) => execFileSync("git", args, {
    cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024
  });
  const parents = git("log", "-1", "--format=%P", "HEAD").trim().split(" ");
  // A PR checkout has a synthetic merge on top of the submitted commits.
  // Its protected tree must match the submitted tip exactly.
  const tip = parents.length === 2 && parents[0] === base ? parents[1] : "HEAD";
  const diff = (from, ...to) => git("diff", "--no-renames", "--name-only", "-z", from, ...to, "--");
  if (tip !== "HEAD" && parseChangedPaths(diff(tip, "HEAD")).length) {
    throw new Error("CONSTITUTION_MERGE_TREE_CHANGED");
  }
  const chain = git("rev-list", "--first-parent", "--reverse", "--parents", base + ".." + tip);
  let ref = base;
  for (const line of chain.trim().split("\n").filter(Boolean)) {
    const [sha, parent, extra] = line.split(" ");
    if (parent !== ref || extra) throw new Error("CONSTITUTION_LINEAR_HISTORY_REQUIRED:" + sha);
    const paths = parseChangedPaths(diff(ref, sha));
    if (paths.length) {
      const next = JSON.parse(git("show", sha + ":" + file));
      try {
        verifyModel(next);
        verifyRevision(next, previous, paths);
      } catch (error) {
        throw new Error(error.message + ":" + sha);
      }
      previous = next;
    }
    ref = sha;
  }
  if (ref !== git("rev-parse", tip).trim()) throw new Error("CONSTITUTION_BASE_NOT_ON_BRANCH");
  const pending = parseChangedPaths(diff(ref), git("ls-files", "--others", "--exclude-standard", "-z"));
  verifyRevision(current, previous, pending);
}
