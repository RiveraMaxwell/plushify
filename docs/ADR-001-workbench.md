# ADR-001: Registered task workbench

The editor is organized around registered task tools (document, cut, pieces, materials, decorate, calibrate, produce) rather than historical page labels. Each tool owns its state and UI adapter; the root editor composes routing, session, and workbench hosts.