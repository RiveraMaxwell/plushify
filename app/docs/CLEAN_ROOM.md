# Clean-room and archive-access policy

The `archive/` directory is quarantined audit material. It is not part of the application distribution or a source of implementation details.

Allowed audit activity is limited to documented black-box observations and file inventories needed for independence review. Prohibited activity includes copying, de-minifying, translating, adapting, reconstructing, or using archive code/assets as a feature specification.

Engineering work must use independently authored requirements, generic domain knowledge, and tests. Any potentially contaminated observation must be disclosed to maintainers before it informs a design decision.