// Web-only external contact links.
// ignore: avoid_web_libraries_in_flutter, deprecated_member_use
import 'dart:html' as html;

void openCompanyContact(String url) {
  if (url.startsWith('tel:') || url.startsWith('mailto:')) {
    html.window.location.href = url;
  }
}
