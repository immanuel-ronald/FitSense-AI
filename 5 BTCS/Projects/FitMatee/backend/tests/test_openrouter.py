import pytest

from app.schemas import ChartInterpretRequest, ExplainRecommendationRequest
from app.services.openrouter import normalize_ai_chart, validate_ai_explanation


def request() -> ChartInterpretRequest:
    return ChartInterpretRequest(
        product_name="Cotton Shirt",
        category="Tops",
        chart_text="Size Chest (in) Waist (in) M 38 32",
        available_sizes=["M"],
    )


def test_normalizes_only_source_values_to_centimeters() -> None:
    result = normalize_ai_chart(
        request(),
        {
            "kind": "body",
            "unit": "in",
            "category": "Tops",
            "rows": [{"size": "M", "measurements": {"chest": 38, "waist": 32}}],
        },
    )
    assert result.source == "ai"
    assert result.category == "Tops"
    assert result.rows[0].measurementsCm == {"chest": 96.5, "waist": 81.3}


def test_does_not_accept_category_without_product_name_evidence() -> None:
    result = normalize_ai_chart(
        request(),
        {
            "kind": "body",
            "unit": "in",
            "category": "Bottoms",
            "rows": [{"size": "M", "measurements": {"chest": 38}}],
        },
    )
    assert result.category is None


def test_rejects_sizes_not_available_for_the_product() -> None:
    with pytest.raises(ValueError, match="not listed as available"):
        normalize_ai_chart(
            request(),
            {
                "kind": "body",
                "unit": "in",
                "rows": [{"size": "L", "measurements": {"chest": 40}}],
            },
        )


def test_rejects_fabricated_measurements() -> None:
    with pytest.raises(ValueError, match="not present in the source"):
        normalize_ai_chart(
            request(),
            {
                "kind": "body",
                "unit": "in",
                "rows": [{"size": "M", "measurements": {"chest": 40}}],
            },
        )


def test_rejects_invalid_size_labels_and_empty_measurements() -> None:
    with pytest.raises(ValueError, match="unsupported size label"):
        normalize_ai_chart(
            request(),
            {
                "kind": "body",
                "unit": "cm",
                "rows": [{"size": "product name", "measurements": {"chest": 38}}],
            },
        )


def test_ai_explanation_cannot_change_sizes_or_add_numeric_measurements() -> None:
    request_data = ExplainRecommendationRequest(
        product_name="Cotton Shirt",
        category="Tops",
        recommended_size="M",
        alternative_size="S",
        confidence="medium",
        comparisons=[
            {
                "measurement": "chest",
                "bodyCm": 94,
                "chartCm": 96,
                "targetCm": 94,
                "differenceCm": 2,
            }
        ],
    )
    assert "M" in validate_ai_explanation(
        request_data,
        "M is the closest match based on the chest comparison.",
    ).explanation
    with pytest.raises(ValueError, match="different size"):
        validate_ai_explanation(request_data, "L would fit better.")
    with pytest.raises(ValueError, match="numeric values"):
        validate_ai_explanation(request_data, "M is best at 100 cm.")
