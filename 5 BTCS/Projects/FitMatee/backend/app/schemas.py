from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

MeasurementName = Literal[
    "chest",
    "shoulder",
    "waist",
    "hip",
    "neck",
    "armLength",
    "sleeveLength",
    "inseam",
    "height",
]
ProductCategoryName = Literal[
    "Tops",
    "Bottoms",
    "Dresses & one-pieces",
    "Outerwear",
    "Activewear",
    "Clothing",
]


class AccountDeletionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ChartInterpretRequest(BaseModel):
    product_name: str = Field(min_length=1, max_length=300)
    category: str = Field(min_length=1, max_length=80)
    chart_text: str = Field(min_length=1, max_length=6000)
    available_sizes: list[str] = Field(default_factory=list, max_length=100)


class MeasurementComparison(BaseModel):
    measurement: MeasurementName
    bodyCm: float = Field(gt=0, le=300)
    chartCm: float = Field(gt=0, le=300)
    targetCm: float = Field(gt=0, le=300)
    differenceCm: float = Field(ge=-300, le=300)


class ExplainRecommendationRequest(BaseModel):
    product_name: str = Field(min_length=1, max_length=300)
    category: ProductCategoryName
    recommended_size: str = Field(min_length=1, max_length=24)
    alternative_size: str | None = Field(default=None, max_length=24)
    confidence: Literal["low", "medium", "high"]
    comparisons: list[MeasurementComparison] = Field(min_length=1, max_length=9)
    missing_information: list[str] = Field(default_factory=list, max_length=15)


class AIChartRow(BaseModel):
    size: str = Field(min_length=1, max_length=24)
    measurements: dict[MeasurementName, float] = Field(min_length=1, max_length=9)


class AIChartPayload(BaseModel):
    kind: Literal["body", "garment", "unknown"]
    unit: Literal["cm", "in"]
    category: ProductCategoryName | None = None
    rows: list[AIChartRow] = Field(min_length=1, max_length=40)


class NormalizedChartRow(BaseModel):
    size: str
    measurementsCm: dict[MeasurementName, float]


class NormalizedChart(BaseModel):
    kind: Literal["body", "garment", "unknown"]
    rows: list[NormalizedChartRow]
    category: ProductCategoryName | None = None
    source: Literal["ai"] = "ai"


class ExplanationResponse(BaseModel):
    explanation: str = Field(min_length=1, max_length=600)

