package com.securepay;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SecurepayBackendApplication {

	public static void main(String[] args) {
		SpringApplication.run(SecurepayBackendApplication.class, args);
	}

}
