package com.securepay.common.appconfig;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ApplicationConfigurationRepository extends JpaRepository<ApplicationConfiguration, String> {
}
