-- Replace the original seeded catalog on databases that still have it.
-- Matching the original descriptions protects independently edited listings.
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
  replacement record;
  department_id text;
  service_id text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public."Service" AS service
    JOIN jsonb_each_text(legacy_services) AS legacy(name, description)
      USING (name, description)
  ) THEN
    RETURN;
  END IF;

  FOR replacement IN
    SELECT * FROM (VALUES
      ('Brand Identity Design', 'Develop a visual identity with a logo, color palette, typography, and usage guidelines.',
        'ADV', 'design', 'services/9630d84a-0f72-4d89-ba48-f1de0d5fbf5b.webp', $packages$[
          {"name":"Basic","description":"Core visual identity assets.","features":["Logo design","Color palette","Typography"]},
          {"name":"Standard","description":"A complete visual identity for your brand.","features":["Logo design","Color palette","Typography","Brand guidelines"],"recommended":true},
          {"name":"Premium","description":"An extended visual identity and brand asset package.","features":["Logo design","Color palette","Typography","Brand guidelines","Social media brand assets"]}
        ]$packages$::jsonb),
      ('Customer Onboarding', 'Build welcome materials and a handoff process that guide new customers through their first steps.',
        'CS', 'business', 'services/a17978cc-bd3f-46b9-b77d-abe88501a2ba.webp', $packages$[
          {"name":"Standard","description":"Welcome materials and customer handoff support.","features":["Welcome materials","Onboarding steps","Handoff process"]}
        ]$packages$::jsonb),
      ('Landing Page Optimization', 'Improve how visitors use landing pages through a review of page speed, accessibility, and conversion paths.',
        'IT', 'sparkles', 'services/49d50c56-bcde-48ef-a9d6-9342b1e31d9c.webp', $packages$[
          {"name":"Essential","description":"A review of key landing page issues.","features":["Page speed review","Accessibility review","Prioritized recommendations"]},
          {"name":"Comprehensive","description":"An expanded landing page and conversion review.","features":["Page speed review","Accessibility review","Conversion path review","Prioritized recommendations"]}
        ]$packages$::jsonb),
      ('Marketing Analytics & Reporting', 'Set up campaign measurement, build performance dashboards, and identify opportunities based on the results.',
        'MKT', 'advertising', 'services/1855c626-685c-48fe-8330-1428aa5d95a0.webp', $packages$[
          {"name":"Essential","description":"Campaign measurement and reporting setup.","features":["Measurement review","Performance dashboard"]},
          {"name":"Comprehensive","description":"Campaign reporting with deeper performance analysis.","features":["Measurement review","Performance dashboard","Opportunity analysis"]}
        ]$packages$::jsonb),
      ('Technical SEO Audit', 'Review crawlability, indexing, and site structure and deliver a prioritized list of fixes.',
        'SEO', 'search', 'services/b769be1e-bd1d-4440-b473-57b2f4a8695c.webp', $packages$[
          {"name":"Standard","description":"A technical review with prioritized recommendations.","features":["Crawlability review","Indexing review","Site structure review","Prioritized fixes"]}
        ]$packages$::jsonb)
    ) AS catalog(name, description, department_code, icon, image_path, packages)
  LOOP
    SELECT id INTO department_id
    FROM public."Department" WHERE code = replacement.department_code;
    IF department_id IS NULL THEN
      RAISE EXCEPTION 'Missing department for catalog refresh: %', replacement.department_code;
    END IF;

    INSERT INTO public."Service"
      (id, name, description, "iconKey", "imagePath", "imageAltText", "isActive", "updatedAt")
    VALUES (gen_random_uuid()::text, replacement.name, replacement.description,
      replacement.icon, replacement.image_path, replacement.name || ' image', true, CURRENT_TIMESTAMP)
    ON CONFLICT (name) DO UPDATE SET
      description = EXCLUDED.description,
      "iconKey" = EXCLUDED."iconKey",
      "imagePath" = EXCLUDED."imagePath",
      "imageAltText" = EXCLUDED."imageAltText",
      "isActive" = true,
      "updatedAt" = CURRENT_TIMESTAMP
    RETURNING id INTO service_id;

    INSERT INTO public."_ServiceDepartments" ("A", "B") VALUES (department_id, service_id)
    ON CONFLICT ("A", "B") DO NOTHING;

    INSERT INTO public."ServicePackage"
      (id, "serviceId", name, description, "includedFeatures", "pricingModel", "displayOrder", "isRecommended", "updatedAt")
    SELECT gen_random_uuid()::text, service_id, package->>'name', package->>'description',
      ARRAY(SELECT jsonb_array_elements_text(package->'features')),
      'CUSTOM_QUOTE', position - 1, COALESCE((package->>'recommended')::boolean, false), CURRENT_TIMESTAMP
    FROM jsonb_array_elements(replacement.packages) WITH ORDINALITY AS packages(package, position)
    ON CONFLICT ("serviceId", name) DO UPDATE SET
      description = EXCLUDED.description,
      "includedFeatures" = EXCLUDED."includedFeatures",
      "pricingModel" = EXCLUDED."pricingModel",
      currency = EXCLUDED.currency,
      amount = NULL,
      "billingInterval" = NULL,
      "displayOrder" = EXCLUDED."displayOrder",
      "isRecommended" = EXCLUDED."isRecommended",
      "isPricingPublic" = true,
      "isActive" = true,
      "updatedAt" = CURRENT_TIMESTAMP;
  END LOOP;

  SELECT id INTO service_id FROM public."Service" WHERE name = 'Brand Identity Design';
  INSERT INTO public."ServiceBenefit" (id, "serviceId", title, description, "displayOrder")
  SELECT gen_random_uuid()::text, service_id, benefit.title, benefit.description, benefit.display_order
  FROM (VALUES
    ('Distinctive Brand Identity', 'Stand out from competitors with a unique and memorable visual identity that reflects your brand’s personality.', 0),
    ('Stronger Brand Credibility', 'Build customer trust through a professional and recognizable brand presence.', 1),
    ('Consistent Brand Experience', 'Maintain a cohesive visual identity across all digital and print touchpoints.', 2)
  ) AS benefit(title, description, display_order)
  WHERE NOT EXISTS (
    SELECT 1 FROM public."ServiceBenefit" AS existing
    WHERE existing."serviceId" = service_id AND existing.title = benefit.title
  );

  UPDATE public."Service" AS service SET "isActive" = false, "updatedAt" = CURRENT_TIMESTAMP
  FROM jsonb_each_text(legacy_services) AS legacy(name, description)
  WHERE service.name = legacy.name AND service.description = legacy.description AND service."isActive";
END;
$migration$;
