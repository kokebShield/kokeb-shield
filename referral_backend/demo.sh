#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:8000}"
INSTITUTION_TOKEN="${INSTITUTION_TOKEN:-demo-token-osc-addis-0001}"

echo "1) Creating anonymous referral..."
CREATE_RES=$(curl -sS -X POST "$BASE_URL/api/referrals/" \
  -H "Content-Type: application/json" \
  -d '{"consented_fields":{"need_type":"medical_72h","subcity":"bole","preferred_language":"am","contact_method":"in_person"}}')
echo "$CREATE_RES"

CODE=$(python -c "import json,sys; print(json.loads(sys.argv[1])['code'])" "$CREATE_RES")
echo "Referral code: $CODE"

echo "2) Checking public status (PENDING)..."
curl -sS "$BASE_URL/api/referrals/$CODE/status/"
echo ""

echo "3) Institution redeems code (binds institution, sets RECEIVED)..."
curl -sS -X POST "$BASE_URL/api/referrals/$CODE/redeem/" \
  -H "Authorization: Token $INSTITUTION_TOKEN"
echo ""

echo "4) Institution updates status: RECEIVED -> ACCEPTED..."
curl -sS -X PATCH "$BASE_URL/api/referrals/$CODE/status/" \
  -H "Authorization: Token $INSTITUTION_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"ACCEPTED"}'
echo ""

echo "5) Institution updates status: ACCEPTED -> APPOINTMENT_SET..."
curl -sS -X PATCH "$BASE_URL/api/referrals/$CODE/status/" \
  -H "Authorization: Token $INSTITUTION_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"APPOINTMENT_SET"}'
echo ""

echo "6) Public status check after updates:"
curl -sS "$BASE_URL/api/referrals/$CODE/status/"
echo ""
