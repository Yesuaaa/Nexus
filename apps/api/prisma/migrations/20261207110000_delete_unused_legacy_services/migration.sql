-- Delete unchanged seed listings retired by the catalog refresh once they have no references.
DO $migration$
DECLARE
  legacy_services CONSTANT jsonb := $legacy${
    "Business Development": "Develop partnerships, opportunities, and strategies for business growth.",
    "Community Management": "Engage online communities, moderate conversations, and grow audiences.",
    "Corporate Events Management": "Plan and coordinate corporate events, logistics, and supporting resources.",
    "Customer Service": "Handle customer inquiries, support concerns, and service follow-ups.",
    "Digital Printing": "Prepare and produce printed marketing and business materials.",
    "Ecommerce Management": "Manage online storefront content, promotions, and sales operations.",
    "Email Marketing": "Create, deliver, and measure email campaigns for client audiences.",
    "Graphic Design": "Create campaign graphics, brand assets, and other visual materials.",
    "Paid Ads Management": "Plan, launch, optimize, and report on paid advertising campaigns.",
    "Product Photography": "Produce professional product photographs for campaigns and commerce.",
    "Search Engine Optimization (SEO)": "Improve organic search visibility through technical and content optimization.",
    "Social Media Management": "Plan, publish, and monitor social media content across client channels.",
    "Video Management / Marketing": "Plan and manage video content for marketing campaigns and channels.",
    "Video Production": "Produce promotional, corporate, and social video content.",
    "Website Design & Development": "Design and build responsive websites aligned with client requirements."
  }$legacy$;
BEGIN
  -- Lock the retired listings before reading references so new links cannot race deletion.
  PERFORM service.id
  FROM public."Service" AS service
  JOIN jsonb_each_text(legacy_services) AS legacy(name, description) USING (name, description)
  WHERE NOT service."isActive"
  ORDER BY service.id
  FOR UPDATE OF service;

  DELETE FROM public."Service" AS service
  USING jsonb_each_text(legacy_services) AS legacy(name, description)
  WHERE service.name = legacy.name AND service.description = legacy.description
    AND NOT service."isActive"
    AND NOT EXISTS (
      SELECT 1 FROM public."ServiceRequest" AS booking WHERE booking."serviceId" = service.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public."ServicePackage" AS package
      JOIN public."ServiceRequest" AS booking ON booking."packageId" = package.id
      WHERE package."serviceId" = service.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public."ServiceInquiry" AS inquiry WHERE inquiry."serviceId" = service.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM public."InquiryConversation" AS conversation WHERE conversation."serviceId" = service.id
    );
END;
$migration$;
