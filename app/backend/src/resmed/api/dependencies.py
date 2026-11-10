"""Composition root: the one place that builds the clock, the DAOs and the services.

Process-wide resources (:class:`AppResources`: clock, card DAO, night index) are built once by
:func:`build_resources` in the app lifespan and kept on ``app.state``. Services are cheap and
built per request on top of them. Tests replace any provider through
``app.dependency_overrides``.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request

from resmed.core.clock import Clock
from resmed.daos.card_dao import CardDao
from resmed.daos.summary_cache_dao import SummaryCacheDao
from resmed.services.device.meta_service import MetaService
from resmed.services.flow.flow_service import FlowService
from resmed.services.nights.night_index import NightIndex
from resmed.services.nights.night_service import NightService
from resmed.settings import Settings


# -- process-wide resources --------------------------------------------------------------------
@dataclass(frozen=True)
class AppResources:
    """What the lifespan creates once and every request reaches through ``app.state``."""

    settings: Settings
    clock: Clock
    card: CardDao
    index: NightIndex


def build_resources(settings: Settings) -> AppResources:
    """Wire the clock, the DAOs and the night index. Nothing is read here: the lifespan runs
    the first :meth:`NightIndex.reload`."""
    clock = Clock(settings.tz, settings.clock_offset_minutes)
    card = CardDao(settings.data, clock)
    index = NightIndex(card, SummaryCacheDao(settings.summary_cache_path), clock)
    return AppResources(settings=settings, clock=clock, card=card, index=index)


def get_resources(request: Request) -> AppResources:
    """The resources the lifespan stored on the app."""
    resources: AppResources = request.app.state.resources
    return resources


ResourcesDep = Annotated[AppResources, Depends(get_resources)]


# -- services ----------------------------------------------------------------------------------
def get_meta_service(resources: ResourcesDep) -> MetaService:
    return MetaService(index=resources.index, card=resources.card, clock=resources.clock)


def get_night_service(resources: ResourcesDep) -> NightService:
    return NightService(index=resources.index, clock=resources.clock)


def get_flow_service(resources: ResourcesDep) -> FlowService:
    return FlowService(index=resources.index, card=resources.card, clock=resources.clock)


MetaServiceDep = Annotated[MetaService, Depends(get_meta_service)]
NightServiceDep = Annotated[NightService, Depends(get_night_service)]
FlowServiceDep = Annotated[FlowService, Depends(get_flow_service)]
