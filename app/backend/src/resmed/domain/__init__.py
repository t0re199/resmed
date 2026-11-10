"""Domain records: plain dataclasses shared by DAOs, services and the API schemas.

Naive datetimes are device clock time (what the files store); aware datetimes are UTC
instants, produced by the services at the edge (``resmed.core.clock``).
"""
