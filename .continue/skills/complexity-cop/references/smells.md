# Complexity Cop — Extended Pattern Reference

This file contains the full complexity pattern bank used in Step 1 of the complexity-cop workflow. The SKILL.md lists the most common patterns; this reference covers the full taxonomy with detection signals, cost descriptions, and the single most effective interrogation question for each.

Use this when the 7 patterns in SKILL.md don't capture what you're seeing in the proposed solution.

---

## Structural Complexity Patterns

### Premature Abstraction

**What it looks like:** An interface, base class, or generic type created before two concrete implementations exist. The abstraction anticipates variation that hasn't materialized.

**Detection signals:**
- Interface with exactly one implementation
- Generic type parameter `T` used in only one concrete way
- Abstract base class with a single subclass
- "We might need to support other X in the future"

**Cost:** Every reader must learn the abstraction to understand the concrete case. Every implementer must fit into a shape designed without real constraints. Future implementations are constrained by an abstraction designed without their input.

**Interrogation question:** "What is the second implementation this interface is designed to accommodate? When does it exist?"

---

### Speculative Generality

**What it looks like:** A system built for flexibility it doesn't need yet — configuration knobs nobody turns, plugin points nobody uses, extension mechanisms for requirements that are hypothetical.

**Detection signals:**
- Configuration keys that always have the same value in every environment
- Plugin or hook points with zero registered handlers
- Strategy pattern with one strategy
- "We want to make this easy to extend later"

**Cost:** Every configuration value must be documented, tested, and understood by operators. Every extension point is API surface that can never be removed without breaking something.

**Interrogation question:** "What is the specific future requirement this flexibility is built for? When do you expect to need it, and what's the cost of adding it then vs. now?"

---

### Unnecessary Indirection

**What it looks like:** Data or control passes through one or more layers that add no transformation, validation, or meaningful abstraction — just forwarding.

**Detection signals:**
- A function that calls another function with the same arguments, unchanged
- A class that exists only to delegate to another class
- A module whose public API is entirely `export { x } from './x'` with no additions
- Adapter that wraps a thing that already has the right shape

**Cost:** Stack traces become harder to read. The reader must follow the chain to find where behavior actually lives. Debugging requires understanding layers that exist only for structural reasons.

**Interrogation question:** "What does this layer do that its caller could not do by calling the next layer directly?"

---

### Configuration Over Convention

**What it looks like:** Behavior driven by configuration values that are, in practice, always the same — the configuration exists "in case we need to change it" but never changes.

**Detection signals:**
- Config files where all values are the defaults
- Feature flags that have been on for six months and nobody has turned them off
- Environment variables that are the same in dev, staging, and production
- Constants defined in config files rather than code

**Cost:** Every operator must understand the configuration surface. Every deployment is a decision about config. Every test must account for config variation. Config files become documentation debt.

**Interrogation question:** "How many distinct values will this configuration realistically take across all environments and deployments over the next year?"

---

### Framework Over Function

**What it looks like:** A framework chosen when a function, a module, or a small library would solve the problem with less overhead. The framework brings conventions, lifecycle hooks, and patterns designed for problems larger than the one at hand.

**Detection signals:**
- A web framework used to serve three endpoints
- An ORM used to run two queries
- A state management library for a component with two state variables
- "We're using [framework] because everyone uses it for this kind of thing"

**Cost:** Framework upgrades are not optional. Framework bugs are your bugs. New team members must learn the framework before they can contribute. The framework's opinions constrain your design even when they don't fit.

**Interrogation question:** "What does the framework provide that a function with the same signature would not provide?"

---

### Distributed Over Simple

**What it looks like:** A network boundary introduced between two things that could share a process, where the distribution adds latency, failure modes, and operational complexity without a concrete requirement driving it.

**Detection signals:**
- Microservice that is called by exactly one other service and owns no shared data
- HTTP call between two services that are always deployed together
- Message queue with one producer and one consumer that are co-located
- "We split this into a separate service for separation of concerns"

**Cost:** Every cross-service call is a potential network failure. Distributed tracing is now required to debug a single request. Deployment is now coordinated across services. Local development requires running multiple processes.

**Interrogation question:** "What specific property of a separate service does this problem require that a module boundary within a single process would not provide?"

---

### Async Over Sync

**What it looks like:** Asynchronous execution introduced without a concrete concurrency or I/O requirement. Everything becomes a `Promise`, a `Future`, a channel, or a coroutine when sequential execution would work.

**Detection signals:**
- `async` functions that contain no `await` calls
- Goroutines that don't share any work with other goroutines
- Promises chained where each step waits for the previous anyway
- "We made it async so it can scale later"

**Cost:** Error handling becomes more complex (unhandled promise rejections, goroutine panics). Execution order becomes harder to reason about. Testing requires async utilities. Stack traces lose their linearity.

**Interrogation question:** "What is the specific concurrency requirement that synchronous execution cannot meet? What blocks while waiting?"

---

## Organizational Complexity Patterns

### Responsibility Sprawl

**What it looks like:** A single module, class, or service that has accumulated responsibilities across multiple unrelated domains — not because they belong together, but because it was convenient.

**Detection signals:**
- A "utils" or "helpers" file that imports from half the codebase
- A class with methods that touch three different database tables
- A service named after the team that owns it rather than the thing it does
- Methods that share a class but could not be described with a single noun

**Cost:** Any change to one responsibility risks breaking another. The file becomes a merge conflict magnet. Testing requires setting up state for all responsibilities even when testing one.

**Interrogation question:** "What is the single noun that describes everything this module does? If you can't name one, what are the nouns — and should they be separate?"

---

### Layering Without Benefit

**What it looks like:** Architectural layers (controller → service → repository → entity) applied uniformly even when a layer adds no logic — every layer exists because the architecture demands it, not because it does work.

**Detection signals:**
- Service methods that call one repository method with the same arguments
- Repository methods that are thin wrappers around an ORM call
- Controllers that map request to service call 1:1 with no validation or transformation
- "That's how we structure everything here"

**Cost:** Adding a feature requires touching N files where N is the number of layers, even when the change is trivial. Reading a feature requires following the call chain across all layers. The architecture becomes a tax on every change.

**Interrogation question:** "What does each layer do for this specific operation that couldn't be done in the layer above or below it?"

---

### Event Spaghetti

**What it looks like:** A system where behavior is wired together through events, hooks, or callbacks in ways that make it impossible to trace what happens when a given action occurs.

**Detection signals:**
- More than three event listeners on the same event
- Events that trigger other events in a chain longer than two hops
- Debugging requires searching for `emit('eventName')` across the whole codebase
- "You just fire the event and the system takes care of it"

**Cost:** The execution path for any given action cannot be determined by reading the code linearly. Adding a listener has non-local effects. Removing a listener is risky because something may depend on it implicitly.

**Interrogation question:** "If I fire this event right now, can you tell me every piece of code that runs as a result, in order, without searching the codebase?"

---

### Abstraction Inversion

**What it looks like:** High-level abstractions implemented in terms of lower-level ones, but then low-level code reimplemented using the high-level abstraction — creating circular dependency between layers.

**Detection signals:**
- A high-level API used inside the module that defines it, for internal operations
- A "core" module that imports from a module that depends on it
- Utility functions that use the application framework they're supposed to be independent of

**Cost:** The layers cannot be reasoned about independently. Testing the low-level pieces requires setting up the high-level context. Replacing one layer requires understanding both.

**Interrogation question:** "Does [module A] depend on [module B], and does [module B] depend on [module A]? If so, why do they need to be separate?"

---

## Temporal Complexity Patterns

### Premature Optimization

**What it looks like:** Performance optimizations applied before a performance problem has been measured — caches added speculatively, algorithms chosen for theoretical O(n) properties, data structures selected for performance that hasn't been needed.

**Detection signals:**
- Cache added "because this will be called a lot"
- Batch processing added before a single-item path was proven to be a bottleneck
- Complex data structure chosen over a simple one "for performance"
- "We don't want to have to rewrite this when scale becomes an issue"

**Cost:** The optimization adds complexity that must be maintained. If the bottleneck is elsewhere, the optimization was wasted. The code is harder to understand and change in service of performance that was never needed.

**Interrogation question:** "What measurement showed this was a bottleneck? What is the actual performance requirement this optimization is meeting?"

---

### Accidental Coupling

**What it looks like:** Two things that should be independent have become coupled through shared state, shared configuration, or implicit timing dependencies — not because they are logically related, but because it was convenient at the time.

**Detection signals:**
- Two features that must be deployed together even though they serve different purposes
- A test that fails depending on the order other tests run
- A configuration change for one feature that affects another
- "Don't change X without also changing Y"

**Cost:** Changes to one thing require understanding the other. Testing one requires setting up the other. Failures in one can cause failures in the other with no obvious connection.

**Interrogation question:** "What is the reason these two things must change together? Is that reason a real constraint or an accident of how they were built?"
