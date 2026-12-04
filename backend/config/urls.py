from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

admin.site.site_header = 'eduCLaaS Oral Assessment – Admin'
admin.site.site_title = 'eduCLaaS Assessment Admin'
admin.site.index_title = 'Assessments, question bank and results'

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('assessments.urls')),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
